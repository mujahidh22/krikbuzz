import type { Pool, PoolClient } from "pg"
import { transaction } from "./index.ts"
import { opening, predictionTarget, type State } from "../domain/cricket.ts"
import { Problem } from "../contracts/validation.ts"

export const buckets = ["0-5","6-10","11+"] as const
type Bucket = typeof buckets[number]
type Pick = {cycle?: number; innings: number; over: number; bucket: Bucket}

export function points(bucket: Bucket, runs: number) {
  const result = runs <= 5 ? 0 : runs <= 10 ? 1 : 2
  return [10,3,0][Math.abs(buckets.indexOf(bucket)-result)]
}

export async function predict(db: Pool, id: string, user: string, pick: Pick) {
  if (!pick || !buckets.includes(pick.bucket) || ![1,2].includes(pick.innings) ||
      !Number.isInteger(pick.over) || pick.over<1 || pick.over>5 ||
      (pick.cycle !== undefined && !Number.isSafeInteger(pick.cycle)))
    throw new Problem(400,"BAD_PICK","Choose an innings, over and runs range.")
  return transaction(db, async client => {
    const row = (await client.query("SELECT state FROM matches WHERE id=$1 FOR SHARE",[id])).rows[0]
    if (!row) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
    const target = predictionTarget(row.state ?? opening())
    if (!target || target.innings !== pick.innings || target.over !== pick.over ||
        (pick.cycle !== undefined && target.cycle !== pick.cycle))
      throw new Problem(409,"OVER_LOCKED","This over is no longer open.")
    const saved = await client.query(
      `INSERT INTO predictions(match_id,cycle,innings,over_no,user_id,bucket)
       VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,
      [id,target.cycle,target.innings,target.over,user,pick.bucket])
    if (!saved.rowCount) throw new Problem(409,"DUPLICATE_PICK","You already picked this over.")
    return {...target, bucket:pick.bucket, status:"pending", points:null}
  })
}

export async function cycleFor(db: Pool, id: string, raw: unknown) {
  const row = (await db.query("SELECT state FROM matches WHERE id=$1",[id])).rows[0]
  if (!row) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
  const current = (row.state as State | null)?.cycle ?? 1
  if (raw === undefined) return current
  if (typeof raw !== "string" || !/^[1-9]\d*$/.test(raw) || Number(raw)>current)
    throw new Problem(400,"BAD_CYCLE","Unknown game.")
  return Number(raw)
}

type Entry = {userId: string; name: string; points: number; correctPicks: number}

export async function standings(db: Pool | PoolClient, id: string, cycle: number, through?: number, user?: string) {
  // Read closing attempts once, including a transition on an incomplete chase over.
  const {rows} = await db.query(
    `SELECT seq,innings,over_no,payload FROM balls WHERE match_id=$1 AND cycle=$2
     AND ($3::bigint IS NULL OR seq<=$3)
     AND (payload->>'overDone'='true' OR payload->>'transition' IS NOT NULL) ORDER BY seq`,
    [id,cycle,through])
  const closingSeq = Number(rows.at(-1)?.seq ?? 0)
  const {rows:picks} = await db.query(
    `SELECT p.innings,p.over_no,p.bucket,p.user_id,u.name FROM predictions p JOIN users u ON u.id=p.user_id
     WHERE p.match_id=$1 AND p.cycle=$2 AND ($3::uuid IS NULL OR user_id=$3)
     ORDER BY p.innings,p.over_no`,[id,cycle,user])
  const totals = new Map<string,Entry>()
  const predictions = picks.map(p => {
    const result = rows.find(b => b.innings===p.innings && b.over_no===p.over_no && b.payload.overDone)
    const ended = rows.some(b => b.innings===p.innings && b.payload.transition)
    const score = result ? points(p.bucket,result.payload.overRuns) : null
    if (score !== null) {
      const item = totals.get(p.user_id) ?? {userId:p.user_id,name:p.name,points:0,correctPicks:0}
      item.points += score
      item.correctPicks += Number(score===10)
      totals.set(p.user_id,item)
    }
    return {cycle,innings:p.innings,over:p.over_no,bucket:p.bucket,points:score,
      status:result ? "settled" : ended ? "void" : "pending"}
  })
  const leaderboard = [...totals.values()].sort((a,b)=>b.points-a.points || b.correctPicks-a.correctPicks ||
    a.userId.localeCompare(b.userId)).map((entry,i)=>({...entry,rank:i+1}))
  return {cycle,closingSeq,leaderboard,predictions}
}
