import type { Pool } from "pg"
import { createHash } from "node:crypto"

type Choice = {text:string;source:"model"|"cache"}
const pending = new WeakMap<Pool,Map<string,Promise<string>>>()

// Only reusable wording or highlight IDs are stored here. Player data stays on the ball.
export async function choose(db:Pool|undefined, identity:object, request:()=>Promise<string>,
  valid:(value:string)=>boolean):Promise<Choice> {
  const generate = async()=>{
    const value = await request()
    if (!valid(value)) throw new Error("Unsupported model choice")
    return value
  }
  if (!db) return {text:await generate(),source:"model"}
  const key = createHash("sha256").update(JSON.stringify(identity)).digest("hex")
  const row = (await db.query("SELECT choice FROM model_choices WHERE key=$1",[key])).rows[0]
  if (row && valid(row.choice)) return {text:row.choice,source:"cache"}
  let active = pending.get(db)
  if (!active) { active=new Map(); pending.set(db,active) }
  const running=active.get(key)
  if (running) return {text:await running,source:"cache"}
  // Keep interactive requests available even if the provider repeatedly returns bad output.
  async function onMiss(pool:Pool) {
    const slot=await pool.query(`INSERT INTO model_budget(day,attempts) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
      ON CONFLICT(day) DO UPDATE SET attempts=model_budget.attempts+1 WHERE model_budget.attempts<24 RETURNING attempts`)
    if (!slot.rowCount) throw new Error("Background model budget reached")
    return generate()
  }
  const work = onMiss(db).then(async text=>{
    await db.query("INSERT INTO model_choices(key,choice) VALUES ($1,$2) ON CONFLICT DO NOTHING",[key,text])
    return text
  })
  active.set(key,work)
  try { return {text:await work,source:"model"} }
  finally {active.delete(key)}
}
