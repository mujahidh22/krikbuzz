import test from "node:test"
import assert from "node:assert/strict"
import { createServer } from "node:http"
import { once } from "node:events"
import { WebSocket } from "ws"
import { demoPath, fixture } from "./http.ts"
import { dispatch } from "../src/database/events.ts"
import { createModel } from "../src/model.ts"

const path = demoPath+"chat"
test("six concurrent attempts, rolling expiry, rejection before storage and approved room events",async t=>{
  const server = createServer(async (req,res)=>{
    let data = ""
    for await (const chunk of req) data += chunk
    const text = JSON.parse(JSON.parse(data).messages[1].content).text
    const content = text==="attack"?"BLOCK":text==="malformed"?"ALLOW!!":"ALLOW"
    res.end(JSON.stringify({choices:[{message:{content}}]}))
  }).listen(0,"127.0.0.1")
  t.after(()=>{server.close()})
  await once(server,"listening")
  const address = server.address()
  assert(address && typeof address!=="string")
  const model = createModel({LLM_BASE_URL:"http://127.0.0.1:"+address.port+"/v1",LLM_MODEL:"fixture"})
  const {db,api,base,signup,hub} = await fixture(t,model)
  const token = await signup("Fan")
  const post = (text:string)=>api(path,{text},token)
  const socket = new WebSocket(base.replace("http","ws")+"/ws?matchId=demo&since=0")
  await once(socket,"open")
  const responses = await Promise.all(Array.from({length:6},()=>post("  Nice   shot! ")))
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,200,200,200,200,429])
  assert.ok(Number(responses.find(r=>r.status===429)?.headers.get("Retry-After"))>0)
  await db.query("UPDATE chat_attempts SET sent_at=now()-interval '10 seconds'")
  assert.equal((await post("attack")).status,422)
  assert.equal((await post("malformed")).status,503)
  assert.equal((await post("चूतिया")).status,422)
  const ok = await post("Great finish")
  assert.equal(ok.status,200)
  const msg = await ok.json()
  const received = once(socket,"message")
  assert.equal(await dispatch(db,hub.broadcast),6)
  const event = JSON.parse((await received)[0].toString())
  assert.equal(event.type,"chat")
  assert.equal(event.message.text,"Nice shot!")
  const history = (await (await api(path)).json()).messages
  assert.equal(history.length,6)
  assert.deepEqual(history.at(-1),msg)
  assert.equal(history.some((m:any)=>m.text==="attack"),false)
})
test("unconfigured moderation never publishes",async t=>{
  const {db,api,signup} = await fixture(t)
  assert.equal((await api(path,{text:"Hello"})).status,401)
  assert.equal((await api(path,{text:"Hello"},await signup("Fan"))).status,503)
  assert.equal(await dispatch(db,()=>{}),0)
})
