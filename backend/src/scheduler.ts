import type { Ball } from "./domain/cricket.ts"
import type { Pool } from "pg"
import { tick } from "./database/matches.ts"

export function startScheduler(pool: Pool, afterCommit: (ball: Ball) => void) {
  let stopped = false
  let timer: NodeJS.Timeout
  async function poll() {
    try {
      const ball = await tick(pool)
      if (ball) afterCommit(ball)
    } catch (error) {
      console.error("Simulator tick failed", error instanceof Error ? error.message : "unknown")
    }
    if (!stopped) timer = setTimeout(poll, 100)
  }
  void poll()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
