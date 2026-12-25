import type { Ball, Snapshot } from "./cricket.js"

export function applyBall(current: Snapshot, ball: Ball): Snapshot {
  if (ball.seq <= current.lastSeq) return current
  if (ball.seq !== current.lastSeq + 1) throw new Error("Non-contiguous replay")
  const batterRuns = [...current.batterRuns]
  batterRuns[current.strike] += ball.batRuns
  const state = ball.transition?.next ?? {
    ...ball.crease, score: ball.score, batterRuns,
    attempt: ball.overDone ? 0 : ball.delivery,
    overRuns: ball.overDone ? 0 : ball.overRuns
  }
  return { ...current, ...state, lastSeq: ball.seq,
    predictionTarget: ball.predictionTarget, balls: [...current.balls.slice(-79), ball] }
}

export function previousFinish(m: Snapshot) {
  return m.balls.find(b => b.cycle === m.cycle - 1 && b.transition?.result)
}
