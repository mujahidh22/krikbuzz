import type { Express } from "express"
import type { Pool } from "pg"
import { capture } from "./database/facts.ts"
import { lineups } from "./domain/cricket.ts"
import { field, throttle } from "./contracts/validation.ts"
import { unavailable, type Model } from "./model.ts"

const refusal = "I can’t answer that from this game’s recorded deliveries."
const intents = {
  top: /^(?:(?:who (?:is|s|was)|whos|show me|show) (?:the )?(?:current )?)?(?:top|highest|leading) (?:run )?scorer(?:s)?$|^who (?:has )?scored (?:the )?most runs$/,
  score: /^(?:(?:what is|whats|show|tell me) (?:the )?)?(?:current |live |match )?score$/,
  rate: /^(?:(?:what is|whats|show) (?:the )?)?(?:current )?run rate$/,
  out: /^(?:who (?:got|is|was|has been) (?:out|dismissed)|dismissals|wickets)$/,
  over: /^(?:how many runs (?:came |were scored )?(?:off |in )?(?:the )?)?(?:last|previous) (?:completed )?over(?: runs)?$/,
  need: /^(?:how many (?:more )?(?:runs )?(?:are |do they )?(?:needed|required|need)(?: to win)?|runs needed|target)$/,
  player: /^(?:how many runs (?:has |did )?([a-z ]+?) (?:score|scored)|(?:runs (?:for|by)|score of) ([a-z ]+)|([a-z ]+) runs)$/
}
const normalize = (s:string) => s.toLowerCase().replace(/[.?!’']/g,"").replace(/\s+/g," ").trim()
type Facts = Awaited<ReturnType<typeof capture>>

export async function answer(facts:Facts,question:string,model?:Model) {
  const {state} = facts
  const q = normalize(question).replace(/ (?:so far|today|in this (?:game|match))$/,"")
  const inning = / (?:in |of |for )?(?:the )?(first|1st|second|2nd|current|this) innings$/.exec(q)
  const which = !inning ? undefined : /first|1st/.test(inning[1]) ? 1 : /second|2nd/.test(inning[1]) ? 2 : state.innings
  const subject = q.slice(0,inning?.index ?? q.length)
  const intent = (Object.keys(intents) as (keyof typeof intents)[]).find(key=>intents[key].test(subject))
  if (!intent || (which && which>state.innings)) return refusal
  const balls = facts.balls.filter(b=>!which || b.innings===which)
  const score = which===1 && state.firstInnings ? state.firstInnings : state.score
  const names = new Map<string,number>()
  for (const b of balls) names.set(b.striker,(names.get(b.striker)??0)+b.batRuns)
  let player:string|undefined
  if (intent==="player") {
    const entity = intents.player.exec(subject)!.slice(1).find(Boolean)
    const matches = lineups.flat().filter(name=>normalize(name)===entity || normalize(name).split(" ")[1]===entity)
    if (matches.length!==1 || !names.has(matches[0])) return refusal
    player = matches[0]
  }
  if (model) {
    const classification = await model("intent",
      "Classify the cricket question. Output exactly one label: top (top scorer or leading batter), score (team runs and wickets), rate (run rate), out (dismissals), over (last over runs), need (chase), player (individual runs), unknown.",
      {question})
    if (classification==="unknown") return refusal
    if (!Object.hasOwn(intents,classification)) throw unavailable()
    if (classification!==intent) return refusal
  }
  switch(intent) {
    case "top": {
      if (!names.size) return "No batter has faced a ball yet."
      const best = Math.max(...names.values())
      const leaders = [...names].filter(([,runs])=>runs===best).map(([name])=>name)
      return leaders.join(", ")+(leaders.length===1?" leads":" share the lead")+" with "+best+(best===1?" run.":" runs.")
    }
    case "player": return player+" has scored "+names.get(player!)+" runs."
    case "score": return "Innings "+(which ?? state.innings)+" is "+score.runs+"/"+score.wickets+" after "+Math.floor(score.legalBalls/6)+"."+score.legalBalls%6+" overs."
    case "rate": return score.legalBalls ? "The run rate is "+(6*score.runs/score.legalBalls).toFixed(2)+" per over." : "No legal deliveries yet."
    case "out": {
      const dismissed = balls.flatMap(b=>b.wicket ? [b.wicket.player] : [])
      return dismissed.length ? dismissed.join(", ")+" out." : "No wickets have fallen."
    }
    case "over": {
      const last = balls.findLast(b=>b.overDone)
      return last ? "The last completed over went for "+last.overRuns+" runs." : "No over has finished yet."
    }
    case "need": return state.firstInnings && which!==1 ? "The target is "+(state.firstInnings.runs+1)+". They need "+
      (state.firstInnings.runs+1-score.runs)+" from "+(30-score.legalBalls)+" balls." : "No chase target has been set for this innings."
  }
}

export function registerAsk(app:Express, db:Pool, model?:Model) {
  app.post("/api/matches/:id/ask",throttle(30),async(req,res)=>{
    const question = field(req.body?.question,"question",240)
    const facts = await capture(db,String(req.params.id))
    res.json({answer:await answer(facts,question,model),asOfSeq:facts.seq,cycle:facts.state.cycle})
  })
}
