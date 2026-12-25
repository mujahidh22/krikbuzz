import type { Ball, Snapshot } from "../domain/cricket.js"
import { applyBall } from "../domain/feed.js"

export async function synchronize(current: Snapshot | undefined, request: (path: string) => Promise<Response>) {
  if (current) {
    const replay = await request("/api/matches/demo/balls?since=" + current.lastSeq)
    if (replay.ok) {
      const { balls } = await replay.json() as { balls: Ball[] }
      return balls.reduce(applyBall, current)
    }
    // A future cursor is explicitly invalid. Other errors must preserve our recovery point.
    if (replay.status !== 400) throw new Error("Replay unavailable")
  }
  const response = await request("/api/matches/demo/snapshot")
  if (!response.ok) throw new Error("Snapshot unavailable")
  return await response.json() as Snapshot
}
