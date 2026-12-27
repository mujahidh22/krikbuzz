// A separate live harness. Run only against a deployment you operate.
import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { setTimeout as sleep } from "node:timers/promises"

const origin = process.env.BASE_URL ?? "http://127.0.0.1:" + (process.env.PORT ?? "3100")
const endpoint = new URL("/api/matches/demo/", origin)
const url = new URL("/ws", origin)
url.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:"
const request = async path => {
  const res = await fetch(new URL(path, endpoint), { signal: AbortSignal.timeout(5000) })
  assert.equal(res.status, 200)
  return res.json()
}
const count = 100
const clients = 50
// The remote clock offset lies between server - receive and server - send.
async function calibrate() {
  if (!process.env.BASE_URL) return {lower:0,upper:0}
  let lower=-Infinity, upper=Infinity
  for (let i=0;i<5;i++) {
    const start=Date.now()
    const res=await fetch(new URL("/api/health",origin),{signal:AbortSignal.timeout(60000)})
    const end=Date.now()
    assert(res.ok && res.headers.has("x-server-time"),"Need server clock for remote timing")
    const server=Number(res.headers.get("x-server-time"))
    await res.body?.cancel()
    lower=Math.max(lower,server-end)
    upper=Math.min(upper,server-start)
  }
  assert(lower<=upper,"Remote clock changed during calibration")
  console.log("Clock offset range in ms",lower,upper)
  return {lower,upper}
}
const before=await calibrate()
const initial = (await request("snapshot")).lastSeq
url.search = "?matchId=demo&since=" + initial
const deadline = Date.now() + 310_000
const viewers = Array.from({ length: clients }, (_, id) => {
  const ws = new WebSocket(url)
  const arrivals = []
  ws.onmessage = message => {
    const received = Date.now()
    const frame = JSON.parse(message.data)
    if (frame.type === "ball") arrivals.push({ id, seq: frame.seq, received })
  }
  return { ws, arrivals }
})

try {
  while (!viewers.every(v => v.ws.readyState === WebSocket.OPEN && v.arrivals.length)) {
    assert(Date.now() < deadline - 295_000, "clients did not all become live")
    await sleep(50)
  }
  const start = (await request("snapshot")).lastSeq
  console.log("Collecting 50 x 100 from", start + 1)
  while (viewers.some(v => (v.arrivals.at(-1)?.seq ?? 0) < start + count)) {
    assert(viewers.every(v => v.ws.readyState === WebSocket.OPEN), "unexpected disconnect")
    assert(Date.now() < deadline, "delivery deadline exceeded")
    await sleep(100)
  }
  await sleep(200)
  const history = (await request("balls?since=" + start)).balls.slice(0, count)
  const expected = Array.from({length:count}, (_, i) => start + i + 1)
  assert.deepEqual(history.map(b => b.seq), expected)
  const times = history.map(b => Date.parse(b.recordedAt))
  const maxGap = Math.max(...times.slice(1).map((ms,i) => ms-times[i]))
  const receipts = viewers.flatMap(({ws,arrivals}) => {
    assert.equal(ws.readyState, WebSocket.OPEN)
    const live = arrivals.filter(r => r.seq > start && r.seq <= start + count)
    assert.deepEqual(live.map(r => r.seq), expected)
    return live.map((r,i) => ({...r, latency:r.received-times[i]}))
  })
  const after=await calibrate()
  const lower=Math.min(before.lower,after.lower)
  const upper=Math.max(before.upper,after.upper)
  const estimate=(lower+upper)/2
  for (const r of receipts) r.latency+=estimate
  receipts.sort((a,b) => a.latency-b.latency)
  const percentile = p => receipts[Math.ceil(p*receipts.length)-1].latency
  const worst = receipts.at(-1)
  console.log({ receipts: receipts.length, start: start + 1, end: start + count,
    maxGap, p50: percentile(.50), p95: percentile(.95), p99: percentile(.99), worst })
  const worstBound=worst.latency+(upper-lower)/2
  console.log("Conservative maximum delivery time in ms",worstBound)
  if (process.env.REPORT_PATH) {
    const report={origin:endpoint.origin,before,after,maxGap,worstBound,
      recorded:history.map(b=>({seq:b.seq,recordedAt:b.recordedAt})),receipts}
    await writeFile(process.env.REPORT_PATH,JSON.stringify(report),{flag:"wx"})
  }
  assert(worstBound < 1000,"Unable to confirm subsecond fan-out")
  assert(maxGap <= 3000)
  // Reconnect from five balls behind while all baseline sockets remain open.
  const cursor=start+count-5
  url.search="?matchId=demo&since="+cursor
  const replay=new WebSocket(url)
  const recovered=[]
  try {
    replay.onmessage=event=>{
      const frame=JSON.parse(event.data)
      if (frame.type==="ball") recovered.push(frame.seq)
    }
    const until=Date.now()+12000
    while (recovered.length<6 && Date.now()<until) await sleep(50)
    assert.deepEqual(recovered.slice(0,6),Array.from({length:6},(_,i)=>cursor+i+1))
    assert.deepEqual((await request("balls?since="+cursor)).balls.slice(0,6).map(b=>b.seq),recovered.slice(0,6))
    console.log("Reconnected from",cursor,"through",recovered.slice(0,6))
  } finally {replay.close()}
} finally {
  for (const { ws } of viewers) ws.close()
}
