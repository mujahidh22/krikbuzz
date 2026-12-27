import { createServer } from "node:http"
import type { TestContext } from "node:test"
import { once } from "node:events"
import assert from "node:assert/strict"
import type { Model } from "../src/model.ts"
import { createApp } from "../src/app.ts"
import { attachHub } from "../src/hub.ts"
import { isolatedDatabase } from "./fixture.ts"

export async function fixture(t: TestContext, model?: Model) {
  const db = await isolatedDatabase(t)
  const server = createServer()
  const hub = attachHub(server, db)
  server.on("request", createApp(db,hub.publish,model))
  db.beforeEnd(() => { hub.close(); server.close() })
  server.listen(0,"127.0.0.1")
  await once(server,"listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = "http://127.0.0.1:" + address.port
  const api = (path: string, body?: unknown, token?: string) => fetch(base+"/api/"+path,{
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type":"application/json", ...(token ? {Authorization:"Bearer "+token} : {}) },
    body:JSON.stringify(body)
  })
  const signup = async (name: string) => {
    const response = await api("auth/signup",{name,email:name+"@example.org",password:"my password"})
    assert.equal(response.status,200)
    return (await response.json()).token as string
  }
  return {db,base,api,signup,hub}
}

export const demoPath = "matches/demo/"
