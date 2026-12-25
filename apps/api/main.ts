import { attachHub } from "./hub.js"
import { startScheduler } from "./scheduler.js"
import { createServer } from "node:http"
import { connect, initialize } from "../../packages/database/index.js"
import { createApp } from "./app.js"

const pool = connect()
await initialize(pool)
const server = createServer(createApp(pool))
const hub = attachHub(server, pool)
const port = Number(process.env.PORT ?? 3100)
server.listen(port, () => console.log("Krikbuzz listening on port", port))
const stopScheduler = startScheduler(pool, hub.publish)
const stop = () => {
  stopScheduler()
  hub.close()
  server.close(() => void pool.end())
}
process.once("SIGINT", stop)
process.once("SIGTERM", stop)
