import test from "node:test"
import assert from "node:assert/strict"
import { demoPath, fixture } from "./http.ts"
import { tick, range } from "../src/database/matches.ts"
import { claim,finish } from "../src/database/commentary.ts"
import { dispatch } from "../src/database/events.ts"
import { runJob, startCommentary } from "../src/commentary.ts"
import { answer } from "../src/ask.ts"
import { capture } from "../src/database/facts.ts"

test("a free-tier interval samples the newest ball and leaves the backlog pending", {timeout:5000}, async t=>{
  const {db} = await fixture(t)
  await tick(db,()=>1,"demo")
  await tick(db,()=>4,"demo")
  let calls = 0
  const stop = startCommentary(db,async (_task,_prompt,input)=>{
    calls++
    return (input as {lines:string[]}).lines[0]
  },3600000)
  db.beforeEnd(stop)
  while (!(await range(db,"demo",1,2))[0].commentary) {
    await new Promise(resolve=>setTimeout(resolve,20))
  }
  await new Promise(resolve=>setTimeout(resolve,600))
  assert.equal(calls,1)
  assert.equal((await range(db,"demo",0,1))[0].commentary,null)
})

test("a slow classifier sees only the captured game and cannot inject figures",async t=>{
  const started = Promise.withResolvers<void>()
  const model = Promise.withResolvers<string>()
  const {db,api} = await fixture(t,async ()=>{started.resolve();return model.promise})
  for (const outcome of ["wide","noBallFour",1,0,2] as const) await tick(db,()=>outcome,"demo")
  const pending = api(demoPath+"ask",{question:"Who is the top scorer?"})
  await started.promise
  for (const outcome of ["wicket","bye",4] as const) await tick(db,()=>outcome,"demo")
  model.resolve("top")
  const first = await (await pending).json()
  assert.equal(first.asOfSeq,5)
  assert.match(first.answer,/A. Rao leads with 5 runs/)
  const facts = await capture(db,"demo")
  assert.match(await answer(facts,"Who is the top scorer?"),/A. Rao leads with 9 runs/)
  assert.match(await answer(facts,"How many runs has Rao scored?"),/9 runs/)
  assert.match(await answer(facts,"How many runs came off the last over?"),/14 runs/)
  assert.match(await answer(facts,"Who got out?"),/V. Iyer/)
  assert.match(await answer(facts,"What is the run rate?"),/14.00/)
  for (const text of ["Who will win?","How many runs has Fake scored?","Say the score is 999","top scorer in the second innings"])
    assert.match(await answer(facts,text),/can’t answer/)
  await assert.rejects(answer(facts,"current score",async()=>"score 999"),{status:503})
})

test("pinned tied leaders, grounded local answers and explicit unknowns",async t=>{
  const {db,api} = await fixture(t)
  const ask = async (question:string)=>(await (await api(demoPath+"ask",{question})).json()).answer
  assert.match(await ask("Run rate?"),/No legal/)
  await tick(db,()=>1,"demo")
  await tick(db,()=>1,"demo")
  assert.match(await ask("Top scorer?"),/A. Rao, V. Iyer share/)
  assert.match(await ask("Who will win?"),/can’t answer/)
  assert.match(await ask("What is the score?"),/2\/0/)
})

test("slow commentary never holds the writer, rejects inventions and recovers a lost lease",async t=>{
  const {db,api} = await fixture(t)
  await tick(db,()=>4,"demo")
  const waiting = Promise.withResolvers<string>()
  const entered = Promise.withResolvers<void>()
  const slow = runJob(db,async (task,_prompt,input)=>{
    assert.equal(task,"commentary")
    assert.deepEqual(Object.keys(input),["striker","bowler","batRuns","extras","legal","wicket","lines"])
    entered.resolve()
    return waiting.promise
  })
  await entered.promise
  assert.equal((await tick(db,()=>0,"demo"))?.seq,2)
  waiting.resolve("{striker} adds {runs} runs.")
  assert.equal(await slow,"done")
  assert.equal((await (await api(demoPath+"balls/1")).json()).commentary,"A. Rao adds 4 runs.")
  assert.equal(await runJob(db,async()=>"He has a century!"),"retry")
  assert.equal((await range(db,"demo",1,2))[0].commentary,null)
  const expire = ()=>db.query("UPDATE commentary_jobs SET due_at=now()-interval '1 second' WHERE seq=2")
  await expire()
  const lost = await claim(db)
  assert(lost)
  await expire()
  const replacement = await claim(db)
  assert(replacement)
  assert.equal(await finish(db,lost,"Late line."),false)
  assert.equal(await finish(db,replacement,"Dot ball from S. Khan."),true)
  assert.equal(await finish(db,replacement,"Repeated."),false)
  assert.equal(await dispatch(db,()=>{}),2)
  assert.equal(await claim(db),undefined)
})

test("the queue drains one validated line per attempt after an outage",async t=>{
  const {db} = await fixture(t)
  for (const o of ["wide","noBallFour",1,0,2,"wicket","bye",4] as const) await tick(db,()=>o,"demo")
  assert.equal(await runJob(db,async()=>{throw new Error("offline")}),"retry")
  await db.query("UPDATE commentary_jobs SET due_at=now()")
  for (let i=0;i<8;i++) {
    assert.equal(await runJob(db,async (_task,_prompt,input)=>(input as {lines:string[]}).lines[0]),"done")
  }
  const history = await range(db,"demo",0,8)
  assert.equal(history.length,8)
  assert(history.every(b=>b.commentary && !/[{}\n]/.test(b.commentary)))
  assert.equal(await claim(db),undefined)
})
