import { createRoot } from "react-dom/client"
import { useEffect, useState } from "react"
import { Wickets } from "./Wickets"
import { Highlights } from "./Highlights"
import { Scorecard } from "./Scorecard"
import { Ask } from "./Ask"
import { Chat } from "./Chat"
import { Predictions } from "./Predictions"
import { Account } from "./Account"
import type { Session } from "./api"
import type { Ball, Snapshot } from "./match"
import { previousFinish } from "./feed"
import { useMatch } from "./useMatch"
import "./style.css"

function outcome(b: Ball) {
  return b.wicket ? "W" : b.extras.wide ? "Wd" : b.extras.noBall ? "Nb" :
    b.extras.bye ? "B" : b.extras.legBye ? "Lb" : String(b.runs)
}
function label(b: Ball) {
  if (b.wicket) return "Bowled! " + b.striker + " is out."
  if (b.extras.wide) return "Wide · one extra"
  if (b.extras.noBall) return "No-ball · free hit follows"
  if (b.extras.bye || b.extras.legBye) return b.extras.bye ? "One bye" : "One leg bye"
  return ["Dot ball", "Single", "Two runs", "Three runs", "Four runs", "", "Six runs"][b.batRuns]
}
function Dot({ball}: {ball: Ball}) {
  return <span className={"dot d" + outcome(ball)} aria-label={label(ball)} role="img" title={label(ball)}>{outcome(ball)}</span>
}
function overs(n: number) { return Math.floor(n / 6) + "." + n % 6 }
function Scoreboard({m,session,live}: {m: Snapshot;session?:Session;live:boolean}) {
  const {score, firstInnings, innings} = m
  const rate = score.legalBalls ? (score.runs * 6 / score.legalBalls).toFixed(2) : "—"
  const active = m.balls.filter(b => b.cycle === m.cycle && b.innings === innings)
  const over = active.at(-1)?.over ?? 1
  const current = active.filter(b => b.over === over)
  const count = current.filter(b => b.legal).length
  const target = firstInnings && firstInnings.runs + 1
  const finish = previousFinish(m)
  const batting = m.lineups[innings-1]
  return <div className="column">
    <section className="panel board">
      <div className="sky">
        <div className="kicker">{innings === 1 ? "1st" : "2nd"} innings <span>•</span> Batting</div>
        <h2>{m.teams[innings-1]}</h2>
        <div className="total" aria-live="polite" aria-atomic="true">
          <span className="sr">{m.teams[innings-1]}, {score.runs} runs for {score.wickets} {score.wickets===1?"wicket":"wickets"}.</span>
          <strong aria-hidden="true">{score.runs}/{score.wickets}</strong>
          <span>{overs(score.legalBalls)} <small>/ 5 ov</small></span>
        </div>
        <div className="rates">CRR <b>{rate}</b> {target && <>Target <b>{target}</b></>}</div>
      </div>
      <div className="chase">{target ? "Need " + (target-score.runs) + " from " + (30-score.legalBalls) + " balls" :
        m.teams[1] + " are bowling"}{m.freeHit && <strong> · Free hit</strong>}</div>
      <div className="over">
        <div className="row"><h3>Over {over}</h3><b>{current.at(-1)?.overRuns ?? 0} runs</b></div>
        <div className="deliveries">{current.map(ball => <Dot key={ball.seq} ball={ball}/>)}
          {Array.from({length:6-count},(_,i) => <span className="dot pending" key={"p"+i}/>)}</div>
      </div>
      <Wickets session={session} live={live}/>
    </section>
    <section className="panel lineup">
      <div className="row"><h3>At the crease</h3><span>Runs</span></div>
      {[m.strike, m.partner].map(index => <div key={index} className="row batter">
        <span>{batting[index]} {index===m.strike && <small>On strike</small>}</span><b>{m.batterRuns[index]}</b>
      </div>)}
    </section>
    <Highlights m={m}/>
    {m.previousResult && <div className="previous">
      Previous game · {m.previousResult}
      {finish && <div>Final ball · {label(finish)} · {finish.score.runs}/{finish.score.wickets}</div>}
    </div>}
  </div>
}
function Feed({m}: {m: Snapshot}) {
  const [filter, setFilter] = useState("All balls")
  const [limit, setLimit] = useState(10)
  const [through,setThrough] = useState<number>()
  const paused = through!==undefined && through>=m.balls[0]?.seq && m.balls.some(b=>b.seq===through && b.cycle===m.cycle)
  const list = m.balls.filter(b => b.cycle === m.cycle && (!paused || b.seq<=through) &&
    (filter === "All balls" || (filter === "Wickets" ? b.wicket : b.batRuns >= 4))).reverse()
  return <section className="feed">
    <div className="row"><h2>Ball by ball</h2>
      <button onClick={()=>setThrough(paused?undefined:m.lastSeq)} disabled={!m.balls.length}>
        {paused ? "Resume"+(m.lastSeq>through?" · "+(m.lastSeq-through)+" new":"") : "Pause feed"}
      </button>
    </div>
    <div className="filters">{["All balls","Boundaries","Wickets"].map(value =>
      <button key={value} aria-pressed={value===filter} onClick={()=>{setFilter(value); setLimit(10)}}>{value}</button>
    )}</div>
    {!list.length && <p className="empty">{filter === "All balls" ? "Waiting for the first ball…" : "No " + filter.toLowerCase() + " yet"}</p>}
    {list.slice(0,limit).map(ball =>
      <div className="delivery" key={ball.seq}>
        <span className="number">{ball.over-1}.{ball.legal ? (ball.score.legalBalls-1)%6+1 : ball.score.legalBalls%6+1}</span>
        <Dot ball={ball}/>
        <div><strong>{ball.commentary ?? label(ball)}</strong><div className="sub">{ball.bowler} to {ball.striker}</div></div>
        <span className="mini">{ball.score.runs}/{ball.score.wickets}<small>{ball.innings===1?"1st":"2nd"} inn</small></span>
      </div>
    )}
    {list.length>limit && <button className="more" onClick={()=>{if (!paused) setThrough(m.lastSeq); setLimit(n=>n+10)}}>Show earlier balls</button>}
  </section>
}
function App() {
  const {match, status, board, revision, messages, storageError} = useMatch()
  const [compact,setCompact] = useState(false)
  useEffect(()=>{
    const update = () => setCompact(window.scrollY>310)
    window.addEventListener("scroll",update,{passive:true})
    return ()=>window.removeEventListener("scroll",update)
  },[])
  const [view,setView] = useState("Feed")
  const [session,setSession] = useState<Session>()
  useEffect(()=>{
    const clear = () => setSession(undefined)
    window.addEventListener("session-expired",clear)
    return ()=>window.removeEventListener("session-expired",clear)
  },[])
  return <>
    <a className="skip" href="#views">Skip to match views</a>
    <header><div className="wrap row">
      <div className="brand"><i/>Krikbuzz <em>Live</em></div>
      <div className="actions"><span role="status" className={"connection "+status}>{status}</span>
        <Account offline={status==="Offline"} session={session} change={setSession}/></div>
    </div></header>
    <main className="wrap">
      {match ? <>
        <div className="eyebrow">Demo match <span>·</span> Game {match.cycle} <span>·</span> 5 overs</div>
        <h1>{match.teams[0]} <span>vs</span> {match.teams[1]}</h1>
        {storageError && <p className="notice" role="status">Offline storage unavailable on this device.</p>}
        {compact && <div className="strip row">
          <b>{match.teams[match.innings-1]}　{match.score.runs}/{match.score.wickets}</b>
          <span>{overs(match.score.legalBalls)} ov · {status}</span>
        </div>}
        {status!=="Live" && <p className="notice">{status} · Showing the last saved score
          {match.balls.length>0 && " at "+new Date(match.balls.at(-1)!.recordedAt).toLocaleString()}</p>}
        <div className="grid">
          <Scoreboard m={match} session={session} live={status==="Live"}/>
          <div className="panel centre">
            <nav id="views" tabIndex={-1} aria-label="Match views">{["Feed","Card","Predict","Chat","Ask"].map(item=>
              <button key={item} aria-label={item==="Card"?"Scorecard":item==="Ask"?"Ask the match":item} aria-pressed={view===item} onClick={()=>setView(item)}>{item}</button>)}</nav>
            <div hidden={view!=="Feed"}><Feed m={match}/></div>
            {view==="Card" && <Scorecard m={match}/>}
            <div hidden={view!=="Ask"}><Ask connected={status==="Live" && view==="Ask"}/></div>
            <div hidden={view!=="Chat"}>
              <Chat messages={messages} session={session} revision={revision} visible={view==="Chat"} connected={status==="Live"}/>
            </div>
            {view==="Predict" && <Predictions key={match.cycle+"-"+session?.user.id} m={match}
              session={session} connected={status==="Live"} board={board} revision={revision}/>}
          </div>
        </div>
      </> : <p className="panel empty">{status === "Connecting" ? "Loading the match…" : status==="Offline" ? "Offline. Waiting for a connection…" : "Match unavailable. Retrying…"}</p>}
    </main>
  </>
}
createRoot(document.getElementById("root")!).render(<App/>)

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register("/sw.js").catch(()=>console.warn("Offline shell unavailable"))
}
