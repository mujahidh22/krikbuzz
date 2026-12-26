import type { Express } from "express"
import type { Pool } from "pg"
import type { Ball } from "./domain/cricket.ts"
import { account, authorize, logout } from "./database/accounts.ts"
import { tick } from "./database/matches.ts"
import { Problem, field, throttle } from "./contracts/validation.ts"

export function registerAuth(app: Express, db: Pool, publish: (ball: Ball) => void) {
  const limit = throttle(20)
  for (const action of ["signup","login"]) {
    app.post("/api/auth/" + action, limit, async (req,res) => {
      const input = req.body ?? {}
      const email = field(input.email,"email",254).toLowerCase()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || "role" in input)
        throw new Problem(400,"BAD_ACCOUNT","Check the email and account fields.")
      const password = input.password
      if (typeof password !== "string" || password.length < 8 || password.length > 256)
        throw new Problem(400,"BAD_PASSWORD","Use 8 to 256 characters for your password.")
      const name = action === "signup" ? field(input.name,"name",50) : undefined
      res.set("Cache-Control","no-store").json(await account(db,email,password,name))
    })
  }
  app.post("/api/auth/logout", async (req,res) => {
    await logout(db, req.headers.authorization)
    res.sendStatus(204)
  })
  app.post("/api/matches/:id/simulate", async (req,res) => {
    await authorize(db, req.headers.authorization, true)
    const ball = await tick(db, undefined, req.params.id)
    if (!ball) throw new Problem(404,"MATCH_NOT_FOUND","Unknown match")
    publish(ball)
    res.json(ball)
  })
}
