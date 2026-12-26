import test from "node:test"
import assert from "node:assert/strict"
import { demoPath, fixture } from "./http.ts"
import { buckets, points, predict, standings } from "../src/database/predictions.ts"
import { dispatch } from "../src/database/events.ts"
import { tick } from "../src/database/matches.ts"
import { opening, type Outcome } from "../src/domain/cricket.ts"

test("bucket edges and all adjacent scores",()=>{
  assert.deepEqual([0,5,6,10,11,30].map(r=>buckets.map(b=>points(b,r))),[
    [10,3,0],[10,3,0],[3,10,3],[3,10,3],[0,3,10],[0,3,10]
  ])
})

test("unique picks, first wide lock, standings retry and earlier cycle reads",async t=>{
  const {api,db,signup} = await fixture(t)
  const [a,b] = await Promise.all([signup("April"),signup("Brian")])
  const path = demoPath+"predictions"
  const body = {innings:1,over:1,bucket:"11+"}
  assert.equal((await api(path,body)).status,401)
  assert.equal((await api(path,{...body,bucket:"12"},a)).status,400)
  assert.equal((await api(path,{...body,cycle:2},a)).status,409)
  const picks = await Promise.all([api(path,body,a),api(path,body,a)])
  assert.deepEqual(picks.map(p=>p.status).sort(),[200,409])
  await api(path,{...body,bucket:"6-10"},b)
  const add = (outcome:Outcome) => tick(db,()=>outcome,"demo")
  await add("wide")
  assert.equal((await api(path,body,b)).status,409)
  assert.equal((await api(path,{...body,over:2},b)).status,200)
  for (const o of ["noBallFour",1,0,2,"wicket","bye",4] as const) await add(o)
  const board = await (await api(demoPath+"leaderboard")).json()
  assert.deepEqual(board.leaderboard.map((x:any)=>[x.rank,x.name,x.points]),[[1,"April",10],[2,"Brian",3]])
  assert.equal(board.closingSeq,8)
  await assert.rejects(dispatch(db,()=>{throw new Error("lost wakeup")}))
  assert.equal(await dispatch(db,(id,event)=>assert.deepEqual(event,{type:"leaderboard",...board})),1)
  assert.equal(await dispatch(db,()=>{}),0)
  assert.equal((await (await api(path+"/me",undefined,b)).json()).predictions[0].points,3)
  await db.query("UPDATE matches SET state=$1",[opening(2)])
  assert.deepEqual(await (await api(demoPath+"leaderboard?cycle=1")).json(),board)
  assert.deepEqual((await (await api(demoPath+"leaderboard")).json()).leaderboard,[])
})

test("writer lock forces a stale pick to observe a no-ball, and a partial chase voids both picks",async t=>{
  const {db,signup} = await fixture(t)
  await signup("Casey")
  const uid = (await db.query("SELECT id FROM users")).rows[0].id
  const pick = (innings:number,over:number) => predict(db,"demo",uid,{innings,over,bucket:"0-5"})
  const writer = await db.connect()
  try {
    await writer.query("BEGIN")
    await writer.query("SELECT * FROM matches FOR UPDATE")
    const rejected = assert.rejects(pick(1,1),{code:"OVER_LOCKED"})
    await writer.query("UPDATE matches SET state=$1",[{...opening(),attempt:1,freeHit:true}])
    await writer.query("COMMIT")
    await rejected
  } finally {writer.release()}
  await db.query("UPDATE matches SET state=$1",[opening(1,{runs:1,wickets:0,legalBalls:30})])
  await pick(2,1)
  await tick(db,()=>"noBall","demo")
  await pick(2,2)
  await tick(db,()=>"wide","demo")
  const result = await standings(db,"demo",1)
  assert.deepEqual(result.predictions.map(p=>p.status),["void","void"])
  assert.deepEqual(result.leaderboard,[])
})
