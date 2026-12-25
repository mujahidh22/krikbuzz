import test from "node:test"
import assert from "node:assert/strict"
import { deliver, opening, type Snapshot } from "../packages/domain/cricket.js"
import { previousFinish } from "../packages/domain/feed.js"
import { synchronize } from "../packages/contracts/recovery.js"

const snapshot: Snapshot = {
  ...opening(1, {runs:0, wickets:10, legalBalls:10}), id:"demo",
  teams:["Mumbai Waves","Delhi Kites"], lastSeq:10, predictionTarget:null, balls:[]
}

test("only a rejected cursor triggers a fresh snapshot", async () => {
  const paths: string[] = []
  const restored = await synchronize({...snapshot, lastSeq:9999}, async path => {
    paths.push(path)
    return path.endsWith("snapshot") ? Response.json(snapshot) : new Response(null,{status:400})
  })
  assert.deepEqual(paths, ["/api/matches/demo/balls?since=9999","/api/matches/demo/snapshot"])
  assert.deepEqual(restored, snapshot)
  await assert.rejects(synchronize(snapshot, async () => new Response(null, {status:503})))
})

test("replay retains the winning wide when the new game opens", async () => {
  const { event } = deliver(snapshot, "wide")
  const ball = {...event,matchId:"demo",seq:11,recordedAt:new Date().toISOString()}
  const next = await synchronize(snapshot, async () => Response.json({ balls:[ball,ball] }))
  assert.equal(next.lastSeq, 11)
  assert.equal(next.cycle, 2)
  assert.equal(next.score.runs, 0)
  assert.equal(next.balls.length,1)
  assert.equal(previousFinish(next)?.score.runs, 1)
  assert.equal(previousFinish(next)?.extras.wide, 1)
  await assert.rejects(synchronize(snapshot, async () => Response.json({ balls:[{...ball,seq:12}] })))
})
