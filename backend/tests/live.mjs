// A separate live harness. Run only against a deployment you operate.
import assert from "node:assert/strict"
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
  receipts.sort((a,b) => a.latency-b.latency)
  const percentile = p => receipts[Math.ceil(p*receipts.length)-1].latency
  const worst = receipts.at(-1)
  console.log({ receipts: receipts.length, start: start + 1, end: start + count,
    maxGap, p50: percentile(.50), p95: percentile(.95), p99: percentile(.99), worst })
  // Only assert latency on the shared local clock. Remote clocks require separate calibration.
  if (!process.env.BASE_URL) {
    assert(receipts[0].latency >= 0 && worst.latency < 1000)
    assert(maxGap <= 3000)
  }
} finally {
  for (const { ws } of viewers) ws.close()
}
