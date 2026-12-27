import type { Pool } from "pg"
import { enqueue } from "./events.ts"
import { transaction } from "./index.ts"
import type { Ball } from "../domain/cricket.ts"

type Job = { owner:string; attempts:number; payload:Ball }

export async function claim(db: Pool, fresh = false):Promise<Job|undefined> {
  const {rows} = await db.query<Job>(
    `WITH candidate AS (
       SELECT match_id,seq FROM commentary_jobs WHERE line IS NULL AND due_at<=now()
       ORDER BY due_at ${fresh ? "DESC" : "ASC"} LIMIT 1 FOR UPDATE SKIP LOCKED
     )
     UPDATE commentary_jobs j SET owner=gen_random_uuid(), due_at=now()+interval '30 seconds', attempts=attempts+1
     FROM candidate c JOIN balls b USING(match_id,seq)
     WHERE j.match_id=c.match_id AND j.seq=c.seq RETURNING owner,attempts,b.payload`)
  return rows[0]
}

export function finish(db:Pool,job:Job,text:string,source:'model'|'cache'='model') {
  const {matchId,seq} = job.payload
  return transaction(db,async client=>{
    const saved = await client.query(
      `UPDATE commentary_jobs SET line=$4,source=$5,owner=NULL WHERE match_id=$1 AND seq=$2 AND owner=$3
       AND line IS NULL AND due_at>now()`,[matchId,seq,job.owner,text,source])
    if (saved.rowCount) await enqueue(client,matchId,{type:"commentary",ballSeq:seq,text})
    return !!saved.rowCount
  })
}

export async function reschedule(db:Pool,job:Job) {
  const delay = Math.min(600,2**Math.min(10,job.attempts)) + Math.random()
  await db.query(`UPDATE commentary_jobs SET owner=NULL,due_at=now()+$4*interval '1 second'
    WHERE match_id=$1 AND seq=$2 AND owner=$3`,[job.payload.matchId,job.payload.seq,job.owner,delay])
}
