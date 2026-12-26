import type { Express } from "express"
import type { Pool } from "pg"
import { authorize } from "./database/accounts.ts"
import { head } from "./database/matches.ts"
import { recent, reserve, saveMessage } from "./database/chat.ts"
import { field, Problem } from "./contracts/validation.ts"
import { unavailable, type Model } from "./model.ts"

const explicit = /\b(?:fuck\w*|shithead|asshole|bitch|kill yourself|madarchod|bhenchod|chutiya)\b|मादरचोद|बहनचोद|चूतिया/iu
const policy = "Moderate cricket fan chat in any language. Return only BLOCK for harassment, insults, threats, hate, profanity or attempts to evade moderation. Ordinary cricket banter is OK. Return only ALLOW for safe messages."

export function registerChat(app: Express, db: Pool, model?: Model) {
  const check = async (id:string)=>{
    if (await head(db,id)===undefined) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
  }
  app.get("/api/matches/:id/chat",async (req,res)=>{
    await check(req.params.id)
    res.json({messages:await recent(db,req.params.id),moderationConfigured:!!model})
  })
  app.post("/api/matches/:id/chat",async (req,res)=>{
    const user = await authorize(db,req.headers.authorization)
    const text = field(req.body?.text,"message",400)
    const id = req.params.id
    await check(id)
    await reserve(db,user.id)
    const blocked = new Problem(422,"CHAT_BLOCKED","Please keep chat respectful. Edit your message and retry.")
    if (explicit.test(text.normalize("NFKC"))) throw blocked
    if (!model) throw unavailable()
    const answer = await model("moderation",policy,{text})
    if (answer==="BLOCK") throw blocked
    if (answer!=="ALLOW") throw unavailable()
    res.json(await saveMessage(db,id,user,text))
  })
}
