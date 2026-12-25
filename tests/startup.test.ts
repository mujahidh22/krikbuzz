import { createServer } from "node:http"
import { once } from "node:events"
import { test } from "node:test"
import assert from "node:assert/strict"
import { createApp } from "../apps/api/app.js"
import { initialize } from "../packages/database/index.js"
import { isolatedDatabase } from "./fixture.js"

test("health has exactly the evaluator response", async t => {
  const server = createServer(createApp(await isolatedDatabase(t))).listen(0, "127.0.0.1")
  t.after(() => { server.close() })
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const response = await fetch("http://127.0.0.1:" + address.port + "/api/health")
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: "ok" })
})

test("concurrent setup preserves an existing demo cursor", async t => {
  const db = await isolatedDatabase(t)
  await db.query("UPDATE matches SET last_seq=42 WHERE id='demo'")
  await Promise.all([initialize(db), initialize(db)])
  const { rows } = await db.query("SELECT id, last_seq FROM matches")
  assert.deepEqual(rows, [{ id: "demo", last_seq: "42" }])
})
