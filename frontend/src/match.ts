// Fields consumed by the scorecard, feed and replay client.
type Score = { runs: number; wickets: number; legalBalls: number }
type Target = { cycle: number; innings: number; over: number } | null
type Crease = { strike: number; partner: number; freeHit: boolean }

type MatchState = Crease & {
  cycle: number
  innings: number
  score: Score
  firstInnings: Score | null
  previousResult: string | null
  batterRuns: number[]
  attempt: number
  overRuns: number
}

export type Ball = {
  type: "ball"
  matchId: string
  seq: number
  recordedAt: string
  commentary?: string | null
  cycle: number
  innings: number
  over: number
  delivery: number
  striker: string
  bowler: string
  batRuns: number
  extras: { wide: number; noBall: number; bye: number; legBye: number }
  legal: boolean
  wicket: { kind: string; player: string } | null
  runs: number
  score: Score
  overRuns: number
  overDone: boolean
  crease: Crease
  predictionTarget: Target
  transition: { result: string | null; next: MatchState } | null
}

export type Summary = {
  cycle:number; innings:number; closingSeq:number; source:"model"|"cache"|"stats"; highlights:string[]
}

export type Snapshot = MatchState & {
  summaries?:Summary[]
  id: string
  teams: string[]
  lineups: string[][]
  lastSeq: number
  predictionTarget: Target
  balls: Ball[]
}
