import type { Express } from "express"
import type { Pool } from "pg"
import { authorize } from "./database/accounts.ts"
import { cycleFor, predict, standings } from "./database/predictions.ts"

export function registerPredictions(app: Express, db: Pool) {
  app.post("/api/matches/:id/predictions", async (req,res) => {
    const user = await authorize(db,req.headers.authorization)
    res.json(await predict(db,req.params.id,user.id,req.body))
  })
  app.get("/api/matches/:id/predictions/me", async (req,res) => {
    const user = await authorize(db,req.headers.authorization)
    const cycle = await cycleFor(db,req.params.id,req.query.cycle)
    const {predictions} = await standings(db,req.params.id,cycle,undefined,user.id)
    res.set("Cache-Control","no-store").json({cycle,predictions})
  })
  app.get("/api/matches/:id/leaderboard", async (req,res) => {
    const cycle = await cycleFor(db,req.params.id,req.query.cycle)
    const {closingSeq,leaderboard} = await standings(db,req.params.id,cycle)
    res.json({cycle,closingSeq,leaderboard})
  })
}
