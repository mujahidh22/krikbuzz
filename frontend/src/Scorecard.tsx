import type { Snapshot } from "./match"

export function Scorecard({m}:{m:Snapshot}) {
  return <section className="activity card">
    <h2>Scorecard</h2>
    {[1,2].filter(innings=>innings<=m.innings).map(innings=>{
      const balls = m.balls.filter(b=>b.innings===innings && b.cycle===m.cycle)
      const score = innings===m.innings ? m.score : m.firstInnings!
      const batting = m.lineups[innings-1]
      const extras = balls.reduce((total,b)=>total+b.runs-b.batRuns,0)
      const bowlers = [...new Set(balls.map(b=>b.bowler))]
      return <section key={innings}>
        <h3 className="row">{m.teams[innings-1]}<span>{score.runs}/{score.wickets}</span></h3>
        <p className="hint">{Math.floor(score.legalBalls/6)}.{score.legalBalls%6} overs · {extras} extras</p>
        <table aria-label={m.teams[innings-1]+" batting"}>
          <thead><tr><th>Batter</th><th>Runs</th><th>Balls</th></tr></thead>
          <tbody>{batting.map((name,index)=>{
            const faced = balls.filter(b=>b.striker===name)
            const current = innings===m.innings && [m.strike,m.partner].includes(index)
            if (!faced.length && !current) return null
            return <tr key={name}>
              <th scope="row">{name} <small>{faced.some(b=>b.wicket)?"bowled":"not out"}</small></th>
              <td>{faced.reduce((n,b)=>n+b.batRuns,0)}</td>
              <td>{faced.filter(b=>!b.extras.wide).length}</td>
            </tr>
          })}</tbody>
        </table>
        {!!bowlers.length && <table aria-label={m.teams[2-innings]+" bowling"}>
          <thead><tr><th>Bowler</th><th>Overs</th><th>Runs</th><th>Wkts</th></tr></thead>
          <tbody>{bowlers.map(name=>{
            const sent = balls.filter(b=>b.bowler===name)
            const legal = sent.filter(b=>b.legal).length
            return <tr key={name}><th scope="row">{name}</th><td>{Math.floor(legal/6)}.{legal%6}</td>
              <td>{sent.reduce((n,b)=>n+b.batRuns+b.extras.noBall+b.extras.wide,0)}</td>
              <td>{sent.filter(b=>b.wicket).length}</td></tr>
          })}</tbody>
        </table>}
      </section>
    })}
  </section>
}
