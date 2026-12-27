import { createServer } from "node:http"
import { once } from "node:events"
import assert from "node:assert/strict"
import test from "node:test"
import { WebSocket } from "ws"
import { isolatedDatabase } from "./fixture.ts"
import { attachHub } from "../src/hub.ts"
import { range, tick } from "../src/database/matches.ts"

test("hub replays in order then handles live, duplicate and missed notifications", { timeout: 10000 }, async t => {
  const pool = await isolatedDatabase(t)
  const server = createServer()
  const hub = attachHub(server, pool)
  pool.beforeEnd(() => { hub.close(); server.close() })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = "ws://127.0.0.1:" + address.port + "/ws?matchId=demo&since="
  async function add() {
    await pool.query("UPDATE matches SET next_tick_at=clock_timestamp()")
    const ball = await tick(pool, () => 1)
    assert(ball)
    return ball
  }
  for (let i=0;i<45;i++) await add()
  const bad = new WebSocket(base + "46")
  const [error] = await once(bad, "error")
  assert.match(error.message, /400/)
  const socket = new WebSocket(base + "41")
  const seq: number[] = []
  const complete = new Promise<void>((resolve, reject) => {
    socket.on("error", reject)
    socket.on("message", raw => {
      const n = JSON.parse(raw.toString()).seq
      seq.push(n)
      if (n === 48) resolve()
    })
  })
  await once(socket, "open")
  for (let i=0;i<2;i++) {
    const ball = await add()
    hub.publish(ball)
    hub.publish(ball)
  }
  await add() // Leave the last committed ball to the database reconciliation check.
  await complete
  assert.deepEqual(seq, [42,43,44,45,46,47,48])
})

test("commits during a paused replay arrive in order while a slow fan is isolated", {timeout:10000}, async t => {
  const pool = await isolatedDatabase(t)
  const entered = Promise.withResolvers<void>()
  const resume = Promise.withResolvers<void>()
  const server = createServer()
  const hub = attachHub(server, pool, async (db, id, since, through) => {
    if (since === 41) return range(db, id, since, 42)
    if (since === 42) {
      entered.resolve()
      await resume.promise
    }
    return range(db, id, since, through)
  })
  pool.beforeEnd(() => { resume.resolve(); hub.close(); server.close() })
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  assert(address && typeof address !== "string")
  const base = "ws://127.0.0.1:" + address.port + "/ws?matchId=demo&since="
  async function commit() {
    await pool.query("UPDATE matches SET next_tick_at=clock_timestamp()")
    const ball = await tick(pool, () => 1)
    assert(ball)
    hub.publish(ball)
  }
  for (let n=1;n<=45;n++) await commit()

  const slow = new WebSocket(base + 45)
  await once(slow, "open")
  slow.pause()
  pool.beforeEnd(() => slow.terminate())
  const fan = new WebSocket(base + 41)
  const received: number[] = []
  const finished = Promise.withResolvers<void>()
  fan.on("message", frame => {
    received.push(JSON.parse(frame.toString()).seq)
    if (received.at(-1) === 48) finished.resolve()
  })
  fan.on("error", finished.reject)
  await entered.promise
  await commit()
  await commit()
  resume.resolve()
  await commit()
  await finished.promise
  assert.deepEqual(received, [42,43,44,45,46,47,48])
  assert.equal(slow.isPaused, true)
})

test("a stalled reader exceeds the queue limit without stalling another viewer or leaking rooms",
  { timeout: 20000 }, async t => {
    const db = await isolatedDatabase(t)
    await db.query("INSERT INTO matches(id,teams) SELECT 'second',teams FROM matches WHERE id='demo'")
    const server = createServer()
    const hub = attachHub(server, db)
    db.beforeEnd(() => { hub.close(); server.close() })
    server.listen(0, "127.0.0.1")
    await once(server,"listening")
    const addr = server.address()
    assert(addr && typeof addr !== "string")
    const base = "ws://127.0.0.1:" + addr.port + "/ws?since=0&matchId="
    const slow = new WebSocket(base+"demo")
    const active = new WebSocket(base+"demo")
    const other = new WebSocket(base+"second")
    const clients = [slow, active, other]
    db.beforeEnd(() => clients.forEach(s => s.terminate()))
    await Promise.all(clients.map(s => once(s,"open")))
    const isolated: string[] = []
    other.on("message", data => isolated.push(data.toString()))
    slow.pause()
    const closed = once(slow,"close")
    const chunk = "x".repeat(64 * 1024)
    for (let i=0; i<320; i++) {
      const next = once(active,"message")
      hub.broadcast("demo", {type:"test", chunk})
      await next
    }
    slow.resume()
    await closed
    const received = once(active,"message")
    const ball = await tick(db)
    assert(ball)
    hub.publish(ball)
    assert.equal(JSON.parse((await received)[0].toString()).seq,1)
    assert.deepEqual(isolated,[])
    assert.equal(other.readyState, WebSocket.OPEN)
  })
