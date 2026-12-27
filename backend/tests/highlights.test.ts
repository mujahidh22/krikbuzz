import test from "node:test"
import assert from "node:assert/strict"
import { choose } from "../src/database/choices.ts"
import { fixture } from "./http.ts"
import { range, snapshot, tick } from "../src/database/matches.ts"
import { runJob } from "../src/commentary.ts"
import { runSummary, summarize } from "../src/summaries.ts"
import { deliver, opening } from "../src/domain/cricket.ts"
import { dispatch } from "../src/database/events.ts"
import type { Model } from "../src/model.ts"

test("equivalent outcomes share only an approved template, never a batter or number",async t=>{
  const {db}=await fixture(t)
  let calls=0
  const model:Model=async(_,__,input)=>{
    assert.equal("striker" in input,false)
    calls++
    return (input as {lines:string[]}).lines[0]
  }
  for (const outcome of [1,1,4,4] as const) {
    await tick(db,()=>outcome,"demo")
    assert.equal(await runJob(db,model,false,true),"done")
  }
  assert.equal(calls,2)
  const balls=await range(db,"demo",0,4)
  assert.deepEqual(balls.map(b=>b.commentary),["A. Rao takes a single.","V. Iyer takes a single.",
    "A. Rao adds 4 runs.","A. Rao adds 4 runs."])
  assert.deepEqual((await db.query("SELECT source FROM commentary_jobs ORDER BY seq")).rows.map(r=>r.source),
    ["model","cache","model","cache"])
  await tick(db,()=>6,"demo")
  assert.equal(await runJob(db,async()=>"He reached 100",false,true),"retry")
  assert.equal((await db.query("SELECT key FROM model_choices")).rowCount,2)
})

test("an innings emits three verified highlights once, including in reconnect snapshots",async t=>{
  const {db}=await fixture(t)
  for(let i=0;i<30;i++)await tick(db,()=>1,"demo")
  const select:Model=async(task)=>{assert.equal(task,"summary");return "total,batting,target"}
  assert.equal(await runSummary(db,select,true),true)
  assert.equal(await runSummary(db,select,true),false)
  const [summary]=(await snapshot(db,"demo"))!.summaries
  assert.equal(summary.closingSeq,30)
  assert.equal(summary.source,"model")
  assert.deepEqual(summary.highlights,["Finished on 30/0 after 30 legal balls.","A. Rao scored 15 off the bat.","The chase target is 31."])
  let received=0
  await dispatch(db,(_,event)=>{
    if ("type" in event && event.type==="innings_summary") {
      received++
      assert.deepEqual(event,{type:"innings_summary",...summary})
    }
  })
  assert.equal(received,1)
})

test("a one-wide chase cannot introduce invented facts or repeat a selection",async()=>{
  const {event}=deliver(opening(1,{runs:0,wickets:10,legalBalls:10}),"wide")
  const ball={...event,matchId:"demo",seq:11,recordedAt:new Date().toISOString()}
  const result=await summarize([ball],async()=>"total,result,extras")
  assert.deepEqual(result.highlights,["Finished on 1/0 after 0 legal balls.","Delhi Kites won.","Extras contributed 1."])
  for (const response of ["total,extras,extras","total,century,result","total,result","total,result,99"]) {
    await assert.rejects(summarize([ball],async()=>response))
  }
})

test("the daily background cap blocks new choices and still serves cached deliveries",async t=>{
  const {db}=await fixture(t)
  let calls=0
  const request=async()=>{calls++; return "approved"}
  const valid=(s:string)=>s==="approved"
  await db.query("INSERT INTO model_budget(day,attempts) VALUES((now() AT TIME ZONE 'UTC')::date,23)")
  const first=await choose(db,{kind:"one"},request,valid)
  assert.equal(first.source,"model")
  await assert.rejects(choose(db,{kind:"two"},request,valid),/budget reached/)
  const repeated=await choose(db,{kind:"one"},request,valid)
  assert.equal(repeated.source,"cache")
  assert.equal(calls,1)
})
