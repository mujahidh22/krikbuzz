import { demo } from "../contracts/index.js"

export const lineups = [
  ["A. Rao", "V. Iyer", "R. Patil", "K. Shah", "S. Kulkarni", "M. Singh", "N. Joshi", "D. Das", "J. Roy", "P. Nath", "Z. Ali"],
  ["S. Gill", "A. Malik", "P. Garg", "T. Sen", "M. Sharma", "K. Dev", "R. Yadav", "I. Verma", "H. Rana", "B. Kumar", "S. Khan"]
]

export type Outcome = "wide" | "noBall" | "noBallFour" | "bye" | "legBye" | "wicket" | 0 | 1 | 2 | 3 | 4 | 6
export type Score = { runs: number; wickets: number; legalBalls: number }
export type Target = { cycle: number; innings: number; over: number } | null
export type State = {
  cycle: number
  innings: number
  score: Score
  firstInnings: Score | null
  previousResult: string | null
  strike: number
  partner: number
  batterRuns: number[]
  attempt: number
  overRuns: number
  freeHit: boolean
}

export function opening(cycle = 1, firstInnings: Score | null = null, previousResult: string | null = null): State {
  return {
    cycle, innings: firstInnings ? 2 : 1, firstInnings, previousResult,
    score: { runs: 0, wickets: 0, legalBalls: 0 },
    strike: 0, partner: 1, batterRuns: Array(11).fill(0),
    attempt: 0, overRuns: 0, freeHit: false
  }
}

export function predictionTarget(s: State): Target {
  const over = Math.floor(s.score.legalBalls / 6) + 1 + Number(s.attempt > 0)
  return over > 5 ? null : { cycle: s.cycle, innings: s.innings, over }
}

export function simulate(s: State, random = Math.random): Outcome {
  const options: Outcome[] = [0, 0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 4, 4, 6, "wicket", "wide", "noBall", "bye", "legBye"]
  const outcome = options[Math.floor(random() * options.length)]
  return s.freeHit && outcome === "wicket" ? 0 : outcome
}

export function deliver(s: State, outcome: Outcome) {
  const { cycle, innings, firstInnings } = s
  const over = 1 + Math.floor(s.score.legalBalls / 6)
  const delivery = s.attempt + 1
  const batting = lineups[innings - 1]
  const striker = batting[s.strike]
  const bowler = lineups[2 - innings][11 - over]
  const extras = {
    wide: Number(outcome === "wide"),
    noBall: Number(outcome === "noBall" || outcome === "noBallFour"),
    bye: Number(outcome === "bye"), legBye: Number(outcome === "legBye")
  }
  const legal = !(extras.noBall || extras.wide)
  if (outcome === "wicket" && s.freeHit) throw new Error("Cannot be bowled on a free hit")
  const wicket = outcome === "wicket" ? { kind: "bowled", player: striker } : null
  const batRuns = typeof outcome === "number" ? outcome : outcome === "noBallFour" ? 4 : 0
  const running = batRuns + extras.bye + extras.legBye
  const runs = running + extras.wide + extras.noBall
  const score = {
    runs: s.score.runs + runs,
    wickets: s.score.wickets + Number(Boolean(wicket)),
    legalBalls: s.score.legalBalls + Number(legal)
  }
  const overDone = legal && score.legalBalls % 6 === 0
  const overRuns = s.overRuns + runs
  const batterRuns = [...s.batterRuns]
  batterRuns[s.strike] += batRuns
  const won = firstInnings !== null && score.runs > firstInnings.runs
  const ended = won || score.wickets === 10 || score.legalBalls === 30
  let strike = wicket ? score.wickets + 1 : s.strike
  let partner = s.partner
  if (Boolean(running % 2) !== overDone) [strike, partner] = [partner, strike]
  let next: State = {
    ...s, strike, partner, batterRuns, score,
    attempt: overDone ? 0 : delivery, overRuns: overDone ? 0 : overRuns,
    freeHit: Boolean(extras.noBall || (extras.wide && s.freeHit))
  }
  let result: string | null = null
  if (ended && !firstInnings) {
    next = opening(cycle, score, s.previousResult)
  } else if (ended && firstInnings) {
    result = won ? demo.teams[1] + " won" : score.runs === firstInnings.runs ? "Match tied" : demo.teams[0] + " won"
    next = opening(cycle + 1, null, result)
  }
  const event = {
    type: "ball" as const, cycle, innings, over, delivery, striker, bowler,
    legal, extras, batRuns, wicket, runs, score, overRuns, overDone, commentary: null,
    predictionTarget: predictionTarget(next), transition: ended ? { result, next } : null,
    // Include the crease after this attempt so reconnecting clients never guess strike.
    crease: { strike: next.strike, partner: next.partner, freeHit: next.freeHit }
  }
  return { event, next }
}

export type Ball = ReturnType<typeof deliver>["event"] & {
  matchId: string; seq: number; recordedAt: string
}
export type Snapshot = State & {
  id: string; teams: string[]; lastSeq: number; predictionTarget: Target; balls: Ball[]
}
