// Long-running local benchmark. All accounts and deliveries live in a disposable schema.
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { createServer } from "node:http"
import { setTimeout as sleep } from "node:timers/promises"
import assert from "node:assert/strict"
import pg from "pg"
import { WebSocket } from "ws"
import { connect, initialize } from "../src/database/index.ts"
import { startDispatch } from "../src/database/events.ts"
import { startSummaries } from "../src/summaries.ts"
import { startCommentary } from "../src/commentary.ts"
import { startScheduler } from "../src/scheduler.ts"
import { attachHub } from "../src/hub.ts"
import { createApp } from "../src/app.ts"

const schema = "bench_"+randomUUID().replaceAll("-","")
const admin = connect()
const db = new pg.Pool({connectionString:process.env.DATABASE_URL,options:"-c search_path="+schema})
const server = createServer()
const hub = attachHub(server,db)
const model = async (task,_prompt,data)=>{
  if (task==="moderation") return data.text==="blocked fixture" ? "BLOCK" : "ALLOW"
  if (task==="intent") return "top"
  if (task==="summary") return data.available?.includes("target") ? "total,extras,target" : "total,extras,result"
  await sleep(1700)
  return data.lines[0]
}
const cleanup = []
try {
  await admin.query("CREATE SCHEMA "+schema)
  await initialize(db)
  server.on("request",createApp(db,hub.publish,model))
  server.listen(Number(process.env.BENCH_PORT ?? 0),"127.0.0.1")
  await once(server,"listening")
  process.env.PORT = String(server.address().port)
  delete process.env.BASE_URL
  const origin = "http://127.0.0.1:"+process.env.PORT
  console.log("Local benchmark with simulated model responses",origin)
  const stopScheduler = startScheduler(db,hub.publish)
  cleanup.push(stopScheduler,startDispatch(db,hub.broadcast),startCommentary(db,model),startSummaries(db,model,true))
  const post = async(path,body,token)=>{
    const res = await fetch(origin+"/api/"+path,{method:"POST",headers:{
      "Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})
    },body:JSON.stringify(body)})
    if (path.endsWith("predictions") && res.status===409) {
      const rejected = await res.json()
      assert.equal(rejected.error.code,"OVER_LOCKED")
      return
    }
    assert.equal(res.status,200)
    return res.json()
  }
  const users = await Promise.all(Array.from({length:5},async(_,i)=>
    (await post("auth/signup",{name:"Test "+i,email:"test"+i+"@local.test",password:randomUUID()})).token))
  const stalled = new WebSocket(origin.replace("http","ws")+"/ws?matchId=demo&since=0")
  await once(stalled,"open")
  stalled.pause()
  cleanup.push(()=>stalled.terminate())
  const activity = async()=>{
    let last
    for(let i=0;i<12;i++){
      await sleep(16000)
      const {predictionTarget:target} = (await (await fetch(origin+"/api/matches")).json()).matches[0]
      await Promise.all(users.map(token=>post("matches/demo/chat",{text:"Nice shot!"},token)))
      if (target && JSON.stringify(target)!==last) {
        last = JSON.stringify(target)
        await Promise.all(users.map(token=>post("matches/demo/predictions",{...target,bucket:"6-10"},token)))
      }
    }
  }
  await Promise.all([activity(),import("./live.mjs")])
  stopScheduler()
  const summaries = await db.query("SELECT count(*) AS total, count(highlights) AS done FROM innings_summaries")
  assert(Number(summaries.rows[0].total)>0)
  console.log("Innings summaries at stop",summaries.rows[0])
  const deadline = Date.now()+15000
  for (;;) {
    const {rows:[row]} = await db.query("SELECT count(*) AS balls,count(line) AS lines FROM balls LEFT JOIN commentary_jobs USING(match_id,seq)")
    if (row.balls===row.lines && !(await db.query("SELECT 1 FROM innings_summaries WHERE highlights IS NULL LIMIT 1")).rowCount) {
      console.log("Simulated commentary coverage after drain",row)
      break
    }
    assert(Date.now()<deadline,"Missing commentary after drain")
    await sleep(250)
  }
} finally {
  cleanup.forEach(fn=>fn())
  hub.close()
  server.close()
  await db.end()
  await admin.query("DROP SCHEMA IF EXISTS "+schema+" CASCADE")
  await admin.end()
}
