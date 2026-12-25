import express from "express"
import { health } from "../../packages/contracts/index.js"

export function createApp() {
  const app = express()
  app.disable("x-powered-by")
  app.get("/api/health", (_req, res) => res.json(health))
  return app
}
