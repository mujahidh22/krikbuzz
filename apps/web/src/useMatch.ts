import { useEffect, useState } from "react"
import type { Ball, Snapshot } from "../../../packages/domain/cricket"

import { applyBall } from "../../../packages/domain/feed"
import { synchronize } from "../../../packages/contracts/recovery"

export function useMatch() {
  const [match, setMatch] = useState<Snapshot>()
  const [status, setStatus] = useState("Connecting")
  useEffect(() => {
    let current: Snapshot | undefined
    let ws: WebSocket | undefined
    let timer: number
    let stopped = false
    let failures = 0
    let lastSeen = Date.now()
    const retry = () => {
      if (stopped) return
      setStatus("Reconnecting")
      clearTimeout(timer)
      timer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** failures++) + Math.random()*300)
    }

    async function connect() {
      if (stopped) return
      try {
        current = await synchronize(current, path => fetch(path, {
          cache: "no-store", signal: AbortSignal.timeout(10000)
        }))
        if (stopped) return
        setMatch(current)
        const scheme = location.protocol === "https:" ? "wss:" : "ws:"
        const client = new WebSocket(scheme + "//" + location.host + "/ws?matchId=demo&since=" + current.lastSeq)
        ws = client
        client.onopen = () => {
          if (client !== ws || stopped) return
          setStatus("Syncing")
          lastSeen = Date.now()
        }
        client.onmessage = ({ data }) => {
          if (!current || stopped || client !== ws) return
          try {
            const ball = JSON.parse(data) as Ball
            if (ball.type !== "ball") return
            current = applyBall(current, ball)
            lastSeen = Date.now()
            failures = 0
            setMatch(current)
            setStatus(lastSeen - Date.parse(ball.recordedAt) > 5000 ? "Syncing" : "Live")
          } catch {
            client.close()
          }
        }
        client.onclose = () => {
          if (client === ws) retry()
        }
      } catch {
        retry()
      }
    }
    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastSeen > 7500) ws.close()
    }, 1500)
    void connect()
    return () => {
      stopped = true
      clearInterval(watchdog)
      clearTimeout(timer)
      ws?.close()
    }
  }, [])
  return { match, status }
}
