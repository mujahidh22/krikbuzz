import type { Ball, Snapshot, Summary } from "./match.ts"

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
  const balls = [...current.balls,ball]
  // Retain the whole game plus the previous finish, even after many extras.
  const cycle = ball.transition?.next.cycle ?? current.cycle
  const first = balls.findIndex(b=>b.cycle===cycle)
  const offset = Math.max(0, Math.min(balls.length-80, first<0 ? balls.length-1 : first-1))
  return { ...current, ...state, lastSeq: ball.seq,
    predictionTarget: ball.predictionTarget, balls: balls.slice(offset) }
}

export function previousFinish(m: Snapshot) {
  return m.balls.find(b => b.cycle === m.cycle - 1 && b.transition?.result)
}

export function mergeSummaries(match:Snapshot, incoming:Summary[]):Snapshot {
  const summaries=new Map((match.summaries??[]).map(s=>[s.closingSeq,s]))
  for (const item of incoming) summaries.set(item.closingSeq,item)
  return {...match,summaries:[...summaries.values()].sort((a,b)=>b.closingSeq-a.closingSeq).slice(0,2)}
}
