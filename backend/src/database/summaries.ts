import type { Pool } from "pg"
import type { Ball } from "../domain/cricket.ts"
import { transaction } from "./index.ts"
import { enqueue } from "./events.ts"

export type Summary = {cycle:number;innings:number;closingSeq:number;source:"model"|"cache"|"stats";highlights:string[]}
type Work = {match_id:string;cycle:number;innings:number;closing_seq:string;owner:string}

export async function getSummaries(db:Pool,id:string,through:number) {
  const {rows} = await db.query<Summary>(
    `SELECT cycle,innings,closing_seq::float8 AS "closingSeq",highlights,source
     FROM innings_summaries WHERE match_id=$1 AND closing_seq<=$2 AND highlights IS NOT NULL
     ORDER BY closing_seq DESC LIMIT 2`,[id,through])
  return rows
}

export async function takeSummary(db:Pool) {
  const {rows:[job]}=await db.query<Work>(
    `WITH next AS (
      SELECT match_id,cycle,innings FROM innings_summaries
      WHERE highlights IS NULL AND due_at<=now()
      ORDER BY closing_seq DESC LIMIT 1 FOR UPDATE SKIP LOCKED
    ) UPDATE innings_summaries s SET owner=gen_random_uuid(),due_at=now()+interval '45 seconds'
      FROM next n WHERE (s.match_id,s.cycle,s.innings)=(n.match_id,n.cycle,n.innings) RETURNING s.*`)
  if (!job) return
  const {rows} = await db.query<{payload:Ball}>(
    "SELECT payload FROM balls WHERE match_id=$1 AND cycle=$2 AND innings=$3 AND seq<=$4 ORDER BY seq",
    [job.match_id,job.cycle,job.innings,job.closing_seq])
  return {job,balls:rows.map(r=>r.payload)}
}

export async function storeSummary(db:Pool,job:Work,summary:Summary) {
  return transaction(db,async client=>{
    const result=await client.query(
      `UPDATE innings_summaries SET highlights=$1,source=$2,owner=NULL
       WHERE match_id=$3 AND closing_seq=$4 AND owner=$5 AND due_at>now() AND highlights IS NULL`,
      [JSON.stringify(summary.highlights),summary.source,job.match_id,job.closing_seq,job.owner])
    if (result.rowCount) await enqueue(client,job.match_id,{type:"innings_summary",...summary})
    return !!result.rowCount
  })
}
