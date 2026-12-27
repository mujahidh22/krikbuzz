import test from "node:test"
import assert from "node:assert/strict"
import type { Ball, Snapshot } from "../src/match.ts"
import { previousFinish, mergeSummaries } from "../src/feed.ts"
import { synchronize } from "../src/recovery.ts"

// Independent HTTP and socket fixtures. The browser does not run the simulator.
const opening = {
  score: {runs:0, wickets:0, legalBalls:0}, strike:0, partner:1,
  batterRuns: Array(11).fill(0), attempt:0, overRuns:0, freeHit:false
}
const snapshot: Snapshot = {
  ...opening, cycle:1, innings:2, previousResult:null,
  firstInnings:{runs:0, wickets:10, legalBalls:10}, id:"demo",
  teams:["Mumbai Waves","Delhi Kites"], lineups:[["A","B"],["C","D"]],
  lastSeq:10, predictionTarget:null, balls:[]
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
  const ball: Ball = {
    type:"ball", matchId:"demo", seq:11, cycle:1, innings:2, over:1, delivery:1,
    recordedAt:"2026-12-26T00:00:00Z", striker:"C", bowler:"A", batRuns:0,
    extras:{wide:1,noBall:0,bye:0,legBye:0}, wicket:null, runs:1, legal:false,
    score:{runs:1,wickets:0,legalBalls:0}, overDone:false, overRuns:1,
    predictionTarget:{cycle:2,innings:1,over:1}, crease:{strike:0,partner:1,freeHit:false},
    transition:{result:"Delhi Kites won",next:{
      ...opening, cycle:2, innings:1, previousResult:"Delhi Kites won", firstInnings:null
    }}
  }
  const next = await synchronize(snapshot, async () => Response.json({ balls:[ball,ball] }))
  assert.equal(next.lastSeq, 11)
  assert.equal(next.cycle, 2)
  assert.equal(next.score.runs, 0)
  assert.equal(next.balls.length,1)
  assert.equal(previousFinish(next)?.score.runs, 1)
  assert.equal(previousFinish(next)?.extras.wide, 1)
  await assert.rejects(synchronize(snapshot, async () => Response.json({ balls:[{...ball,seq:12}] })))
})

test("late and repeated summaries keep the two most recent innings in closing order",()=>{
  const recap=(closingSeq:number)=>({cycle:1,innings:1,source:"cache" as const,closingSeq,highlights:["a","b","c"]})
  const m=mergeSummaries(snapshot,[recap(30),recap(60)])
  const refreshed=mergeSummaries(m,[recap(60),recap(90),recap(30)])
  assert.deepEqual(refreshed.summaries?.map(s=>s.closingSeq),[90,60])
})
