import type { Pool } from "pg"
import type { Ball } from "../domain/cricket.ts"
import { opening, type State } from "../domain/cricket.ts"
import { Problem } from "../contracts/validation.ts"

export async function capture(db:Pool,id:string) {
  const row = (await db.query("SELECT last_seq,state FROM matches WHERE id=$1",[id])).rows[0]
  if (!row) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
  const state: State = row.state ?? opening()
  const seq = Number(row.last_seq)
  const {rows} = await db.query<{payload:Ball}>(
    "SELECT payload FROM balls WHERE match_id=$1 AND cycle=$2 AND seq<=$3 ORDER BY seq",[id,state.cycle,seq])
  return {seq,state,balls:rows.map(r=>r.payload)}
}
