import test from "node:test"
import assert from "node:assert/strict"
import { createPublicKey, verify } from "node:crypto"
import { fixture, demoPath } from "./http.ts"
import { tick } from "../src/database/matches.ts"
import { identity } from "../src/database/wickets.ts"
import { pushEndpoint, sendAlerts } from "../src/wickets.ts"

const route=demoPath+"notifications"
const endpoint="https://fcm.googleapis.com/fcm/send/fake-key:12345678"

test("push is restricted to supported service endpoints",()=>{
  for (const url of [endpoint,"https://updates.push.services.mozilla.com/wpush/v2/mock_value",
    "https://web.push.apple.com/123456789"]) assert.equal(pushEndpoint(url),url)
  for (const url of [null,"http://localhost",endpoint+"?next=example.com",endpoint+"/../test",
    "https://fcm.googleapis.com@localhost/fcm/send/abcdefgh","https://localhost/fcm/send/abcdefgh",
    "https://fcm.googleapis.com.example.org/fcm/send/abcdefgh"]) assert.throws(()=>pushEndpoint(url))
})

test("one signed, empty wakeup per wicket and browser, with opt-out after logout",async t=>{
  const {db,api,signup}=await fixture(t)
  const key=await (await api(route)).json()
  assert.deepEqual(Object.keys(key),["publicKey"])
  assert.equal(Buffer.from(key.publicKey,"base64url").length,65)
  assert.deepEqual(await (await api(route)).json(),key)
  assert.equal((await api(route,{endpoint})).status,401)
  const token=await signup("wickets")
  assert.equal((await api(route,{endpoint:"https://localhost"},token)).status,400)
  for(let i=0;i<2;i++)assert.equal((await api(route,{endpoint},token)).status,204)
  await tick(db,()=>1,"demo")
  assert.equal(await sendAlerts(db),false)
  await tick(db,()=>"wicket","demo")
  const seen:RequestInit[]=[]
  const transport:typeof fetch=async(url,options)=>{
    assert.equal(url,endpoint)
    seen.push(options!)
    return new Response(null,{status:201})
  }
  await Promise.all([sendAlerts(db,transport),sendAlerts(db,transport)])
  assert.equal(seen.length,1)
  assert.equal(seen[0].redirect,"error")
  assert.equal(seen[0].body,undefined)
  const auth=new Headers(seen[0].headers).get("Authorization")!
  const [,header,data,sig,k]=/^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(auth)!
  assert.equal(k,key.publicKey)
  const claims=JSON.parse(Buffer.from(data,"base64url").toString())
  assert.equal(claims.aud,"https://fcm.googleapis.com")
  assert(claims.exp>Date.now()/1000 && claims.exp<Date.now()/1000+3601)
  const pub=createPublicKey({key:await identity(db),format:"jwk"})
  assert(verify("sha256",Buffer.from(header+"."+data),{key:pub,dsaEncoding:"ieee-p1363"},Buffer.from(sig,"base64url")))
  const get=async()=> (await api(route+"/inbox",{endpoint})).json()
  assert.deepEqual(await get(),{alerts:[{seq:2,player:"V. Iyer",bowler:"S. Khan",runs:1,wickets:1}]})
  assert.deepEqual(await get(),{alerts:[]})
  await tick(db,()=>"wicket","demo")
  assert.equal((await api(route+"/disable",{endpoint})).status,204)
  assert.equal(await sendAlerts(db),false)
})

test("a transient push failure retries, an expired subscription is removed",async t=>{
  const {db,api,signup}=await fixture(t)
  await api(route,{endpoint},await signup("expired"))
  await tick(db,()=>"wicket","demo")
  await sendAlerts(db,async()=>new Response(null,{status:503}))
  assert.equal(await sendAlerts(db),false)
  assert.equal((await db.query("UPDATE wicket_alerts SET due_at=now() WHERE attempts=1")).rowCount,1)
  await sendAlerts(db,async()=>new Response(null,{status:410}))
  assert.equal((await db.query("SELECT id FROM push_subscriptions")).rowCount,0)
  assert.equal((await db.query("SELECT seq FROM wicket_alerts")).rowCount,0)
})
