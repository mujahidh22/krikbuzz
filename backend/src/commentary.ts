import type { Pool } from "pg"
import type { Ball } from "./domain/cricket.ts"
import { claim, finish, reschedule } from "./database/commentary.ts"
import type { Model } from "./model.ts"

function patterns(b:Ball) {
  if (b.wicket) return ["Bowled! {bowler} gets {striker}.","{striker} is bowled by {bowler}."]
  if (b.extras.wide) return ["Wide from {bowler}.","{bowler} concedes a wide."]
  if (b.extras.noBall && b.batRuns) return ["No-ball and {runs} off the bat for {striker}!","{striker} hits {runs} off a no-ball."]
  if (b.extras.noBall) return ["No-ball from {bowler}.","{bowler} concedes a no-ball."]
  if (b.extras.bye) return ["A bye as {striker} crosses.","One bye off {bowler}."]
  if (b.extras.legBye) return ["A leg bye off {bowler}.","One leg bye as {striker} crosses."]
  if (!b.batRuns) return ["Dot ball from {bowler}.","{striker} gets no run."]
  if (b.batRuns===1) return ["{striker} takes a single.","One run to {striker}."]
  return ["{striker} adds {runs} runs.","{runs} to {striker} off {bowler}!", "{striker} scores {runs}."]
}

export async function generate(model: Model, ball:Ball) {
  const {striker,bowler,batRuns,extras,legal,wicket} = ball
  const lines = patterns(ball)
  const line = await model("commentary",
    "Write one lively cricket commentary line by choosing an exact template from lines. Preserve braces and placeholders. Return only that template.",
    {striker,bowler,batRuns,extras,legal,wicket,lines})
  if (!lines.includes(line)) throw new Error("Unsupported commentary")
  return line.replace("{bowler}",bowler).replace("{striker}",striker).replace("{runs}",String(batRuns))
}

export async function runJob(db:Pool,model:Model,fresh=false) {
  const job = await claim(db,fresh)
  if (!job) return "idle"
  try {
    const text = await generate(model,job.payload)
    return await finish(db,job,text) ? "done" : "expired"
  } catch {
    await reschedule(db,job)
    return "retry"
  }
}

export function startCommentary(db:Pool,model?:Model,intervalMs=0) {
  if (!model) return ()=>{}
  if (!Number.isSafeInteger(intervalMs) || intervalMs<0 || intervalMs>2147483647)
    throw new Error("Invalid LLM_COMMENTARY_INTERVAL_MS")
  let stopped = false
  const timers:NodeJS.Timeout[] = []
  // Reserve one slot for recent balls while the second drains older jobs.
  async function work(slot:number) {
    let delay = 500
    try {
      const outcome = await runJob(db,model!,slot===0)
      if (outcome==="retry") delay = 5000
      if (outcome!=="idle") delay = Math.max(delay,intervalMs)
    } catch { delay=5000; console.error("Commentary worker unavailable, retrying") }
    if (!stopped) timers[slot] = setTimeout(work,delay,slot)
  }
  void work(0)
  // A quota-limited demo only samples fresh deliveries. Keep older jobs for later.
  if (!intervalMs) void work(1)
  return ()=>{stopped=true;timers.forEach(clearTimeout)}
}
