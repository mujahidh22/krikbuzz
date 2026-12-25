import test from "node:test"
import assert from "node:assert/strict"
import { deliver, opening, predictionTarget, type Outcome } from "../packages/domain/cricket.js"

test("worked over credits bat runs, legal balls, dismissals and strike", () => {
  let state = opening()
  const outcomes: Outcome[] = ["wide", "noBallFour", 1, 0, 2, "wicket", "bye", 4]
  assert.equal(predictionTarget(state)?.over, 1)
  for (const [i, outcome] of outcomes.entries()) {
    const { event, next } = deliver(state, outcome)
    assert.equal(event.delivery, i + 1)
    assert.equal(event.score.runs, [1,6,7,7,9,9,10,14][i])
    assert.equal(event.score.legalBalls, Math.max(0, i - 1))
    assert.equal(event.predictionTarget?.over, 2)
    assert.equal(next.strike, [0,0,1,1,1,2,0,2][i])
    state = next
  }
  assert.deepEqual(state.batterRuns.slice(0,3), [9,2,0])
  assert.deepEqual(state.score, { runs: 14, wickets: 1, legalBalls: 6 })
  assert.equal(state.attempt, 0)
})

test("wide wins chase and final score survives reset", () => {
  let state = opening()
  for (let i=0; i<30; i++) state = deliver(state, 0).next
  assert.equal(state.innings, 2)
  const { event, next } = deliver(state, "wide")
  assert.equal(next.cycle, 2)
  assert.equal(next.innings, 1)
  assert.equal(event.overDone, false)
  assert.deepEqual(event.score, { runs: 1, legalBalls: 0, wickets: 0 })
  assert.equal(event.transition?.result, "Delhi Kites won")
})

test("tied innings, all out, free hit and strike on an odd final run", () => {
  let state = opening()
  for (let i=0; i<60; i++) state = deliver(state, 0).next
  assert.equal(state.previousResult, "Match tied")
  for (let i=0; i<10; i++) state = deliver(state, "wicket").next
  assert.equal(state.firstInnings?.wickets, 10)
  const free = deliver(opening(), "noBall").next
  assert.throws(() => deliver(free, "wicket"))
  assert.equal(deliver(free, "wide").next.freeHit, true)
  state = opening()
  for (let i=0; i<5; i++) state = deliver(state, 0).next
  assert.equal(deliver(state, 1).next.strike, 0)
})
