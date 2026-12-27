import type { Pool } from "pg"
import { demo } from "../contracts/index.ts"
import { deliver, lineups, opening, predictionTarget, simulate, type Ball, type State, type Outcome } from "../domain/cricket.ts"
import { queueWicket } from "./wickets.ts"
import { getSummaries } from "./summaries.ts"
import { enqueue } from "./events.ts"
import { transaction } from "./index.ts"

type MatchRow = { id: string; teams: string[]; last_seq: string; state: State | null }

function describe(row: MatchRow) {
  const state = row.state ?? opening()
  return { id: row.id, teams: row.teams, status: "live", lastSeq: Number(row.last_seq),
    ...state, predictionTarget: predictionTarget(state) }
}

export async function matches(db: Pool) {
  const rows = await db.query<MatchRow>("SELECT * FROM matches ORDER BY id")
  return rows.rows.map(describe)
}

export async function head(db: Pool, id: string) {
  const row = (await db.query("SELECT last_seq FROM matches WHERE id=$1", [id])).rows[0]
  return row && Number(row.last_seq)
}

export async function range(db: Pool, id: string, since: number, through: number): Promise<Ball[]> {
  const { rows } = await db.query(
    `SELECT b.payload,j.line FROM balls b LEFT JOIN commentary_jobs j USING(match_id,seq)
     WHERE b.match_id=$1 AND b.seq>$2 AND b.seq<=$3 ORDER BY b.seq LIMIT 256`,
    [id, since, through])
  return rows.map(row => ({...row.payload,commentary:row.line ?? null}))
}

export async function snapshot(db: Pool, id: string) {
  const row = (await db.query<MatchRow>("SELECT * FROM matches WHERE id=$1", [id])).rows[0]
  if (!row) return
  const current = describe(row)
  // The fixed upper bound makes the snapshot consistent even if another ball commits now.
  // A game can exceed 80 attempts after extras. Keep all its deliveries for the scorecard.
  const first = (await db.query(
    "SELECT seq FROM balls WHERE match_id=$1 AND cycle=$2 ORDER BY seq LIMIT 1",[id,current.cycle])).rows[0]
  let cursor = Math.max(0, Math.min(current.lastSeq-80, Number(first?.seq ?? current.lastSeq)-2))
  const balls: Ball[] = []
  while (cursor<current.lastSeq) {
    const chunk = await range(db,id,cursor,current.lastSeq)
    if (!chunk.length) throw new Error("Missing scorecard deliveries")
    balls.push(...chunk)
    cursor = chunk.at(-1)!.seq
  }
  return { ...current, lineups, balls, summaries:await getSummaries(db,id,current.lastSeq) }
}

export function tick(db: Pool, pick: (s: State) => Outcome = simulate, manualId?: string) {
  return transaction(db, async client => {
    const row = (await client.query<MatchRow>(
      "SELECT * FROM matches WHERE id=$1 AND ($2 OR next_tick_at <= clock_timestamp()) FOR UPDATE", [manualId ?? demo.id, manualId !== undefined]
    )).rows[0]
    if (!row) return
    const state = row.state ?? opening()
    const { event, next } = deliver(state, pick(state))
    const seq = Number(row.last_seq) + 1
    const ball: Ball = { ...event, seq, matchId: row.id, recordedAt: new Date().toISOString() }
    await client.query(
      "INSERT INTO balls(match_id,seq,cycle,innings,over_no,attempt,payload) VALUES ($1,$2,$3,$4,$5,$6,$7)",
      [row.id, seq, event.cycle, event.innings, event.over, event.delivery, ball])
    await client.query(
      "UPDATE matches SET state=$1, last_seq=$2, next_tick_at=clock_timestamp()+interval '2 seconds' WHERE id=$3",
      [next, seq, row.id])
    await client.query("INSERT INTO commentary_jobs(match_id,seq) VALUES ($1,$2)",[row.id,seq])
    if (ball.wicket) await queueWicket(client,row.id,seq)
    if (ball.transition) await client.query(
      "INSERT INTO innings_summaries(match_id,cycle,innings,closing_seq) VALUES ($1,$2,$3,$4)",
      [row.id,ball.cycle,ball.innings,seq])
    if (ball.overDone || ball.transition)
      await enqueue(client,row.id,{type:"leaderboard",cycle:ball.cycle,closingSeq:seq})
    return ball
  })
}
