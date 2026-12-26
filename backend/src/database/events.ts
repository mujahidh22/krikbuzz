import type { Pool, PoolClient } from "pg"
import { transaction } from "./index.ts"
import { standings } from "./predictions.ts"

export type Broadcast = (id: string, event: object) => void

export async function enqueue(client: PoolClient, id: string, event: object) {
  await client.query("INSERT INTO outbox(match_id,event) VALUES ($1,$2)",[id,event])
}

// Single-node dispatch. A failed commit can repeat an event, so consumers merge by identity.
export async function dispatch(db: Pool, send: Broadcast) {
  return transaction(db,async client => {
    const {rows} = await client.query("SELECT * FROM outbox ORDER BY id LIMIT 32 FOR UPDATE SKIP LOCKED")
    for (const {match_id:id,event} of rows) {
      if (event.type==="leaderboard") {
        const {leaderboard} = await standings(client,id,event.cycle,event.closingSeq)
        send(id,{...event,leaderboard})
      } else send(id,event)
    }
    if (rows.length) await client.query("DELETE FROM outbox WHERE id=ANY($1::bigint[])",[rows.map(r=>r.id)])
    return rows.length
  })
}

export function startDispatch(db: Pool, send: Broadcast) {
  let busy = false
  const timer = setInterval(async ()=>{
    if (busy) return
    busy = true
    try { await dispatch(db, send) }
    catch { console.error("Room update failed, retrying") }
    finally {busy = false}
  },150)
  return () => clearInterval(timer)
}
