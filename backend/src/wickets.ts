import { createPrivateKey, sign, type JsonWebKey } from "node:crypto"
import type { Express } from "express"
import type { Pool } from "pg"
import { Problem, throttle } from "./contracts/validation.ts"
import { authorize } from "./database/accounts.ts"
import { head } from "./database/matches.ts"
import { claimAlerts, identity, inbox, settleAlert, subscribe, unsubscribe } from "./database/wickets.ts"

// These URLs are capabilities. Never follow redirects, log them or accept arbitrary hosts.
export function pushEndpoint(input:unknown) {
  if (typeof input==="string" && input.length<=2048 &&
      /^https:\/\/(?:fcm\.googleapis\.com\/(?:fcm\/send|wp)|updates\.push\.services\.mozilla\.com\/wpush\/v[12]|web\.push\.apple\.com)\/[A-Za-z0-9_:=\-]{8,}$/.test(input)) return input
  throw new Problem(400,"BAD_ENDPOINT","Unsupported push service on this device.")
}

function publicKey(key:JsonWebKey) {
  return Buffer.concat([Buffer.from([4]),Buffer.from(key.x!,"base64url"),Buffer.from(key.y!,"base64url")]).toString("base64url")
}

export function registerWickets(app:Express,db:Pool) {
  const route="/api/matches/:id/notifications"
  const limit=throttle(20)
  app.get(route,async(req,res)=>{
    if (await head(db,req.params.id)===undefined) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
    res.set("Cache-Control","no-store").json({publicKey:publicKey(await identity(db))})
  })
  app.post(route,limit,async(req,res)=>{
    await authorize(db,req.headers.authorization)
    const id=String(req.params.id)
    if (await head(db,id)===undefined) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
    await subscribe(db,id,pushEndpoint(req.body?.endpoint))
    res.sendStatus(204)
  })
  // Devices can receive public alerts and revoke them even after signing out.
  app.post(route+"/disable",limit,async(req,res)=>{
    await unsubscribe(db,String(req.params.id),pushEndpoint(req.body?.endpoint))
    res.sendStatus(204)
  })
  app.post(route+"/inbox",async(req,res)=>{
    const alerts=await inbox(db,String(req.params.id),pushEndpoint(req.body?.endpoint))
    res.set("Cache-Control","no-store").json({alerts})
  })
}

const encode=(data:object)=>Buffer.from(JSON.stringify(data)).toString("base64url")

// RFC 8292 VAPID. An empty Web Push request wakes the service worker, which
// retrieves only this browser's recent wickets directly from the match API.
export function authorization(key:JsonWebKey,endpoint:string) {
  const claims={aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,
    sub:"https://github.com/mujahidh22/krikbuzz"}
  const body=encode({typ:"JWT",alg:"ES256"})+"."+encode(claims)
  const signature=sign("sha256",Buffer.from(body),{key:createPrivateKey({key,format:"jwk"}),dsaEncoding:"ieee-p1363"})
  return "vapid t="+body+"."+signature.toString("base64url")+", k="+publicKey(key)
}

export async function sendAlerts(db:Pool,transport:typeof fetch=fetch) {
  const batch=await claimAlerts(db)
  if (!batch.length) return false
  const key=await identity(db)
  await Promise.all(batch.map(async alert=>{
    const url=pushEndpoint(alert.endpoint)
    const response=await transport(url,{method:"POST",redirect:"error",signal:AbortSignal.timeout(5000),
      headers:{Authorization:authorization(key,url),TTL:"90",Urgency:"high"}}).catch(()=>undefined)
    if (!response) return
    await response.body?.cancel()
    await settleAlert(db,alert,response.status)
  }))
  return true
}

export function startWickets(db:Pool) {
  let stopped=false
  let timer:NodeJS.Timeout
  async function poll() {
    let delay=1000
    try { if (await sendAlerts(db)) delay=100 }
    catch { console.error("Wicket notification deferred") }
    if (!stopped) timer=setTimeout(poll,delay)
  }
  void poll()
  return ()=>{stopped=true;clearTimeout(timer)}
}
