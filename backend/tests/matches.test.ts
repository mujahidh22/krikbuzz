import { once } from "node:events"
import { createServer } from "node:http"
import test from "node:test"
import assert from "node:assert/strict"
import { tick, snapshot } from "../src/database/matches.ts"
import { initialize } from "../src/database/index.ts"
import { createApp } from "../src/app.ts"
import { isolatedDatabase } from "./fixture.ts"

test("failed writes roll back the cursor and only one writer wins", async t => {
  const db = await isolatedDatabase(t)
  await db.query("ALTER TABLE matches ADD CONSTRAINT fail CHECK (last_seq=0)")
  await assert.rejects(tick(db))
  assert.equal((await db.query("SELECT * FROM balls")).rowCount, 0)
  await db.query("ALTER TABLE matches DROP CONSTRAINT fail")
  const winners = (await Promise.all([tick(db), tick(db)])).filter(Boolean)
  assert.equal(winners.length, 1)
  assert.equal(winners[0]?.seq, 1)
})

test("HTTP replay returns every delivery across batches and loops", async t => {
  const db = await isolatedDatabase(t)
  const server = createServer(createApp(db)).listen(0, "127.0.0.1")
  t.after(() => { server.close() })
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const get = (path: string) => fetch("http://127.0.0.1:" + address.port + "/api/matches" + path)
  for (let i=1; i<=260; i++) {
    await db.query("UPDATE matches SET next_tick_at=clock_timestamp()")
    const ball = await tick(db, () => 1)
    assert.equal(ball?.seq, i)
  }
  await initialize(db)
  const snap = await snapshot(db,"demo")
  assert.equal(snap?.cycle, 5)
  assert.equal(snap?.lastSeq, 260)
  assert.deepEqual(snap?.lineups.map(players => players.length), [11, 11])
  assert.equal(snap?.lineups[0][0], snap?.balls.find(b => b.cycle === 5)?.striker)
  assert.equal((await (await get("")).json()).matches[0].lastSeq,260)
  assert.deepEqual(await (await get("/demo/snapshot")).json(),snap)
  const history = async (q: string) => (await (await get("/demo/balls"+q)).json()).balls
  const balls = await history("")
  assert.deepEqual(balls.map((b: {seq:number})=>b.seq),Array.from({length:260},(_,i)=>i+1))
  assert.deepEqual(await history("?since=258"),balls.slice(-2))
  assert.deepEqual(await history("?since=260"),[])
  for (const cursor of ["-1", "1.2", "261", "bad", "9007199254740992"]) {
    assert.equal((await get("/demo/balls?since="+cursor)).status,400)
  }
  assert.equal((await get("/unknown/balls")).status,404)
})

test("a scorecard keeps the full current game after an unusually long over",async t=>{
  const db = await isolatedDatabase(t)
  for (let n=0;n<81;n++) await tick(db,()=>"wide","demo")
  const result = await snapshot(db,"demo")
  assert.equal(result?.balls.length,81)
  assert.equal(result?.score.runs,81)
})
