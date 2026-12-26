import type { Pool } from "pg"
import { transaction } from "./index.ts"
import { enqueue } from "./events.ts"
import type { User } from "./accounts.ts"
import { Problem } from "../contracts/validation.ts"

export function reserve(db: Pool, uid:string) {
  return transaction(db,async client=>{
    await client.query("SELECT id FROM users WHERE id=$1 FOR UPDATE",[uid])
    await client.query("DELETE FROM chat_attempts WHERE user_id=$1 AND sent_at<=clock_timestamp()-interval '10 seconds'",[uid])
    const {rows:[row]} = await client.query(
      `SELECT count(*) AS attempts, ceil(extract(epoch FROM min(sent_at)+interval '10 seconds'-clock_timestamp())) AS wait
       FROM chat_attempts WHERE user_id=$1`,[uid])
    if (Number(row.attempts)>=5) throw new Problem(429,"CHAT_LIMIT","Five messages in ten seconds. Try again shortly.",Math.max(1,Number(row.wait)))
    await client.query("INSERT INTO chat_attempts(user_id) VALUES ($1)",[uid])
  })
}

export function saveMessage(db: Pool,id:string,user:User,text:string) {
  return transaction(db,async client=>{
    const {rows:[row]} = await client.query(
      'INSERT INTO chat_messages(match_id,user_id,body) VALUES ($1,$2,$3) RETURNING id,sent_at AS "sentAt"',
      [id,user.id,text])
    const message = {...row,name:user.name,text}
    await enqueue(client,id,{type:"chat",message})
    return message
  })
}

export async function recent(db: Pool,id:string) {
  const {rows} = await db.query(
    `SELECT m.id,u.name,m.body AS text,m.sent_at AS "sentAt" FROM chat_messages m JOIN users u ON m.user_id=u.id
     WHERE m.match_id=$1 ORDER BY m.id DESC LIMIT 50`,[id])
  return rows.reverse()
}
