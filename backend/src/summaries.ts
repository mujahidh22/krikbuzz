import type { Pool } from "pg"
import type { Ball } from "./domain/cricket.ts"
import { choose } from "./database/choices.ts"
import { storeSummary, takeSummary, type Summary } from "./database/summaries.ts"
import type { Model } from "./model.ts"

export async function summarize(balls:Ball[], model?:Model, cache?:Pool):Promise<Summary> {
  const end=balls.at(-1)
  if (!end?.transition) throw new Error("Innings is still open")
  const {cycle,innings,seq:closingSeq,score} = end
  const batters = new Map<string,number>()
  let extras=0, boundaries=0
  for (const b of balls) {
    batters.set(b.striker,(batters.get(b.striker)??0)+b.batRuns)
    extras+=b.runs-b.batRuns
    if (b.batRuns>=4) boundaries++
  }
  const leaders=[...batters].sort((a,b)=>b[1]-a[1])
  const best=balls.filter(b=>b.overDone).sort((a,b)=>b.overRuns-a.overRuns)[0]
  const facts:Record<string,string>={
    total:`Finished on ${score.runs}/${score.wickets} after ${score.legalBalls} legal balls.`,
    extras:`Extras contributed ${extras}.`,
    boundaries:`Boundaries hit: ${boundaries}.`
  }
  if (leaders[0][1]>0) facts.batting=`${leaders[0][0]} scored ${leaders[0][1]} off the bat.`
  if (best) facts.over=`Over ${best.over} yielded ${best.overRuns} runs.`
  if (end.transition.result) facts.result=end.transition.result+"."
  if (end.transition.next.firstInnings) facts.target=`The chase target is ${score.runs+1}.`
  let keys=["total",facts.batting?"batting":"extras",facts.result?"result":"target"]
  let source:Summary["source"]="stats"
  if (model) {
    const available=Object.keys(facts)
    const input=cache ? {available,innings,wickets:score.wickets>0,hasBoundaries:boundaries>0} : {available,facts}
    const prompt="Select three distinct cricket highlight IDs from available. Include total. Prefer batting, result or target if present. Reply with only three IDs separated by commas."
    const parse=(text:string)=>text.split(",").map(k=>k.trim())
    const selection=await choose(cache,{task:"summary",prompt,input},
      ()=>model("summary",prompt,input),text=>{
        const ids=parse(text)
        return ids.length===3 && new Set(ids).size===3 && ids.includes("total") && ids.every(id=>available.includes(id))
      })
    keys=parse(selection.text)
    source=selection.source
  }
  return {cycle,innings,closingSeq,source,highlights:keys.map(id=>facts[id])}
}

export async function runSummary(db:Pool,model?:Model,reuse=false) {
  const work=await takeSummary(db)
  if (!work) return false
  const summary=await summarize(work.balls,model,reuse?db:undefined)
  return storeSummary(db,work.job,summary)
}

export function startSummaries(db:Pool,model?:Model,reuse=false) {
  let stopped=false
  let timer:NodeJS.Timeout
  async function poll() {
    let delay=1000
    try { if (await runSummary(db,model,reuse)) delay=250 }
    catch { delay=30000; console.error("Innings summary deferred") }
    if (!stopped) timer=setTimeout(poll,delay)
  }
  void poll()
  return ()=>{stopped=true;clearTimeout(timer)}
}
