import { attachHub } from "./hub.ts"
import { startScheduler } from "./scheduler.ts"
import { createServer } from "node:http"
import { connect, initialize } from "./database/index.ts"
import { createApp } from "./app.ts"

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
