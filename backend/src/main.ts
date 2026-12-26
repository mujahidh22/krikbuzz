import { startCommentary } from "./commentary.ts"
import { createModel } from "./model.ts"
import { startDispatch } from "./database/events.ts"
import { attachHub } from "./hub.ts"
import { startScheduler } from "./scheduler.ts"
import { createServer } from "node:http"
import { connect, initialize } from "./database/index.ts"
import { createApp } from "./app.ts"

const pool = connect()
await initialize(pool)
const model = createModel()
const server = createServer()
const hub = attachHub(server, pool)
server.on("request", createApp(pool, hub.publish, model))
const port = Number(process.env.PORT ?? 3100)
server.listen(port, () => console.log("Krikbuzz listening on port", port))
const stopCommentary = startCommentary(pool,model,Number(process.env.LLM_COMMENTARY_INTERVAL_MS ?? 0))
const stopDispatch = startDispatch(pool,hub.broadcast)
const stopScheduler = startScheduler(pool, hub.publish)
const stop = () => {
  stopScheduler()
  stopDispatch()
  stopCommentary()
  hub.close()
  server.close(() => void pool.end())
}
process.once("SIGINT", stop)
process.once("SIGTERM", stop)
