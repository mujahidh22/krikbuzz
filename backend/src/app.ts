import { registerWickets } from "./wickets.ts"
import express from "express"
import { once } from "node:events"
import type { Pool } from "pg"
import { health, parseCursor } from "./contracts/index.ts"
import { head, matches, range, snapshot } from "./database/matches.ts"

import { registerAsk } from "./ask.ts"
import { registerChat } from "./chat.ts"
import type { Model } from "./model.ts"
import { registerPredictions } from "./predictions.ts"
import { registerAuth } from "./auth.ts"
import { Problem } from "./contracts/validation.ts"
import type { Ball } from "./domain/cricket.ts"

export function createApp(db: Pool, publish: (ball: Ball) => void = () => {}, model?: Model) {
  const app = express()
  if (process.env.RENDER==="true") app.set("trust proxy",1)
  app.disable("x-powered-by")
  app.use(express.json({limit:"8kb"}))
  registerAuth(app, db, publish)
  registerPredictions(app,db)
  registerChat(app,db,model)
  registerAsk(app,db,model)
  registerWickets(app,db)
  app.get("/api/health", (_req, res) => res.set("Cache-Control","no-store").set("X-Server-Time",String(Date.now())).json(health))
  app.get("/api/matches", async (_req, res) => res.json({ matches: await matches(db) }))
  app.get("/api/matches/:id/snapshot", async (req, res) => {
    const match = await snapshot(db, req.params.id)
    if (!match) return res.status(404).json({ error: { code: "MATCH_NOT_FOUND", message: "Unknown match" } })
    return res.set("X-Server-Time",String(Date.now())).json(match)
  })
  app.get("/api/matches/:id/balls/:seq",async(req,res)=>{
    const seq = parseCursor(req.params.seq)
    if (!seq) throw new Problem(400,"BAD_SEQUENCE","Invalid delivery")
    const [ball] = await range(db,req.params.id,seq-1,seq)
    if (!ball) throw new Problem(404,"BALL_NOT_FOUND","Unknown delivery")
    res.json(ball)
  })
  app.get("/api/matches/:id/balls", async (req, res) => {
    const id = req.params.id
    const through = await head(db, id)
    if (through === undefined) return res.status(404).json({ error: { code: "MATCH_NOT_FOUND", message: "Unknown match" } })
    let cursor = parseCursor(req.query.since)
    if (cursor === null || cursor > through) {
      return res.status(400).json({ error: { code: "BAD_CURSOR", message: "Invalid ball cursor" } })
    }
    res.type("json").write('{"balls":[')
    let separator = ""
    const abort = new AbortController()
    res.on("close", () => abort.abort())
    while (cursor < through && !res.destroyed) {
      const balls = await range(db, id, cursor, through)
      if (!balls.length || balls[0].seq !== cursor + 1) throw new Error("Incomplete history")
      cursor = balls[balls.length - 1].seq
      const chunk = separator + balls.map(ball => JSON.stringify(ball)).join(",")
      separator = ","
      if (!res.write(chunk)) await once(res, "drain", { signal: abort.signal })
    }
    res.end("]}")
  })
  const onError: express.ErrorRequestHandler = (error, _req, res, _next) => {
    if (res.headersSent) return res.destroy()
    if (error instanceof Problem) {
      if (error.retry) res.set("Retry-After",String(error.retry))
      return res.status(error.status).json({error:{code:error.code,message:error.message}})
    }
    if (error?.status >= 400 && error.status < 500)
      return res.status(error.status).json({error:{code:"BAD_REQUEST",message:"Invalid request body."}})
    console.error("Request failed", error?.code ?? "unknown")
    res.status(503).json({ error: { code: "UNAVAILABLE", message: "Match temporarily unavailable" } })
  }
  app.use(express.static("dist/web"))
  app.use(onError)
  return app
}
