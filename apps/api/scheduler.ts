import type { Pool } from "pg"
import { tick } from "../../packages/database/matches.js"

export function startScheduler(pool: Pool, afterCommit: (seq: number) => void) {
  let stopped = false
  let timer: NodeJS.Timeout
  async function poll() {
    try {
      const ball = await tick(pool)
      if (ball) afterCommit(ball.seq)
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
