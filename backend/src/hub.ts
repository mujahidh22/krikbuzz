import type { Server } from "node:http"
import type { Pool } from "pg"
import { WebSocket, WebSocketServer } from "ws"
import { parseCursor } from "./contracts/index.ts"
import type { Ball } from "./domain/cricket.ts"
import { head, range } from "./database/matches.ts"

type Viewer = {
  socket: WebSocket
  cursor: number
  target: number
  draining: boolean
  alive: boolean
}

export function attachHub(server: Server, db: Pool, readRange = range) {
  const hub = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  const rooms = new Map<string, Set<Viewer>>()
  let closing = false
  let checking = false

  function send(viewer: Viewer, seq: number, frame: string) {
    if (viewer.socket.bufferedAmount > 512 * 1024) throw new Error("Slow viewer")
    viewer.socket.send(frame)
    viewer.cursor = seq
  }

  async function drain(id: string, viewer: Viewer) {
    if (viewer.draining) return
    viewer.draining = true
    try {
      while (viewer.cursor < viewer.target && viewer.socket.readyState === WebSocket.OPEN) {
        const balls = await readRange(db, id, viewer.cursor, viewer.target)
        if (!balls.length) throw new Error("Missing delivery")
        for (const ball of balls) {
          if (viewer.socket.readyState !== WebSocket.OPEN) return
          if (ball.seq !== viewer.cursor + 1) throw new Error("History gap")
          send(viewer, ball.seq, JSON.stringify(ball))
        }
      }
    } catch {
      viewer.socket.terminate()
    } finally {
      viewer.draining = false
    }
  }

  // Auxiliary events have their own identities and never advance the ball cursor.
  function broadcast(matchId: string, event: object) {
    const frame = JSON.stringify({ ...event, matchId })
    for (const v of rooms.get(matchId) ?? []) {
      if (v.socket.readyState !== WebSocket.OPEN) continue
      try { send(v, v.cursor, frame) } catch { v.socket.terminate() }
    }
  }

  function publish(ball: Ball) {
    const frame = JSON.stringify(ball)
    for (const v of rooms.get(ball.matchId) ?? []) {
      if (v.socket.readyState !== WebSocket.OPEN || v.cursor >= ball.seq) continue
      v.target = Math.max(v.target, ball.seq)
      if (v.draining) continue
      if (ball.seq === v.cursor + 1) {
        try { send(v, ball.seq, frame) } catch { v.socket.terminate() }
      } else {
        void drain(ball.matchId, v)
      }
    }
  }

  server.on("upgrade", async (req, socket, buffer) => {
    const reject = (status: string) => socket.end("HTTP/1.1 " + status + "\r\nConnection: close\r\n\r\n")
    socket.on("error", () => socket.destroy())
    try {
      const url = new URL(req.url ?? "/", "http://localhost")
      if (url.pathname !== "/ws") return reject("404 Not Found")
      const origin = req.headers.origin
      const allowed = process.env.ALLOWED_ORIGIN
      if (origin && (allowed ? origin !== allowed :
          !["http://" + req.headers.host, "https://" + req.headers.host].includes(origin))) {
        return reject("403 Forbidden")
      }
      const id = url.searchParams.get("matchId")
      const since = parseCursor(url.searchParams.get("since") ?? undefined)
      if (!id || since === null || url.searchParams.getAll("since").length > 1) return reject("400 Bad Request")
      const latest = await head(db, id)
      if (latest === undefined) return reject("404 Not Found")
      if (since > latest) return reject("400 Bad Request")
      if (closing || socket.destroyed) return socket.destroy()
      hub.handleUpgrade(req, socket, buffer, ws => {
        const viewers = rooms.get(id) ?? new Set<Viewer>()
        const viewer: Viewer = { socket: ws, cursor: since, target: latest, draining: false, alive: true }
        rooms.set(id, viewers)
        viewers.add(viewer)
        ws.on("error", () => ws.terminate())
        ws.on("pong", () => { viewer.alive = true })
        ws.on("close", () => {
          viewers.delete(viewer)
          if (!viewers.size) rooms.delete(id)
        })
        // Register before capturing the replay boundary. Commits during this read raise target.
        void head(db, id).then(seq => {
          viewer.target = Math.max(viewer.target, seq)
          void drain(id, viewer)
        }).catch(() => ws.terminate())
      })
    } catch {
      reject("503 Service Unavailable")
    }
  })

  const reconcile = setInterval(async () => {
    if (!rooms.size || checking) return
    checking = true
    try {
      const { rows } = await db.query("SELECT id,last_seq FROM matches WHERE id=ANY($1::text[])", [[...rooms.keys()]])
      for (const row of rows) {
        for (const v of rooms.get(row.id) ?? []) {
          v.target = Math.max(v.target, Number(row.last_seq))
          if (v.cursor < v.target) void drain(row.id, v)
        }
      }
    } catch {
      console.error("Room reconciliation failed, retrying")
    } finally {
      checking = false
    }
  }, 250)
  const heartbeat = setInterval(() => {
    for (const room of rooms.values()) for (const v of room) {
      if (!v.alive) v.socket.terminate()
      else { v.alive = false; v.socket.ping() }
    }
  }, 15000)
  return {
    publish, broadcast,
    close() {
      closing = true
      clearInterval(reconcile)
      clearInterval(heartbeat)
      for (const ws of hub.clients) ws.terminate()
      hub.close()
    }
  }
}
