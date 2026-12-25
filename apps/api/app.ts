import express from "express"
import { once } from "node:events"
import type { Pool } from "pg"
import { health, parseCursor } from "../../packages/contracts/index.js"
import { head, matches, range, snapshot } from "../../packages/database/matches.js"

export function createApp(db: Pool) {
  const app = express()
  app.disable("x-powered-by")
  app.get("/api/health", (_req, res) => res.json(health))
  app.get("/api/matches", async (_req, res) => res.json({ matches: await matches(db) }))
  app.get("/api/matches/:id/snapshot", async (req, res) => {
    const match = await snapshot(db, req.params.id)
    if (!match) return res.status(404).json({ error: { code: "MATCH_NOT_FOUND", message: "Unknown match" } })
    return res.json(match)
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
    console.error("Request failed", error instanceof Error ? error.message : "unknown")
    res.status(503).json({ error: { code: "UNAVAILABLE", message: "Match temporarily unavailable" } })
  }
  app.use(express.static("dist/web"))
  app.use(onError)
  return app
}
