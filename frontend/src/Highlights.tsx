import type { Snapshot } from "./match"

export function Highlights({m}:{m:Snapshot}) {
  const summaries=m.summaries ?? []
  if (!summaries.length) return null
  return <section className="panel recaps" aria-label="Innings highlights">
    {summaries.map((item,i)=><details key={item.closingSeq} open={i===0}>
      <summary>
        <span>{m.teams[item.innings-1]} · Game {item.cycle}</span>
        <strong>{item.source==="stats"?"Innings highlights":"AI highlights"}</strong>
      </summary>
      <ol>{item.highlights.map((line,n)=><li key={n}>{line}</li>)}</ol>
    </details>)}
  </section>
}
