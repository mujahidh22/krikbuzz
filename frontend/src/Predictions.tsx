import { useEffect, useState } from "react"
import { api, demo, type Session } from "./api"
import type { Snapshot } from "./match"

type Pick = {innings:number; over:number; bucket:string; status:string; points:number|null}
export type Board = {cycle:number; closingSeq:number; leaderboard:{
  rank:number; userId:string; name:string; points:number; correctPicks:number
}[]}

type Props = {m:Snapshot; session?:Session; board?:Board; connected:boolean; revision:number}
export function Predictions({m,session,board,connected,revision}: Props) {
  const [previous,setPrevious] = useState(false)
  const cycle = m.cycle-Number(previous)
  const [saved,setSaved] = useState<Board>()
  const [picks,setPicks] = useState<Pick[]>([])
  const [error,setError] = useState("")
  const [busy,setBusy] = useState(false)
  const [reload,setReload] = useState(0)
  const [loading,setLoading] = useState(true)
  const target = previous ? null : m.predictionTarget
  const ranking = board?.cycle===cycle && (saved?.cycle!==cycle || board.closingSeq>=saved.closingSeq)
    ? board : saved?.cycle===cycle ? saved : undefined
  useEffect(()=>{
    let stale = false
    const query = "?cycle="+cycle
    setLoading(true)
    setError("")
    Promise.all([
      api<Board>(demo+"leaderboard"+query),
      session ? api<{predictions:Pick[]}>(demo+"predictions/me"+query,undefined,session) : undefined
    ]).then(([result,mine])=>{
      if (stale) return
      setSaved(result)
      setPicks(mine?.predictions ?? [])
    }).catch(e=>{ if(!stale) setError(e.message) })
      .finally(()=>{if(!stale) setLoading(false)})
    return ()=>{stale=true}
  },[cycle,session,revision,board?.closingSeq,reload])
  const picked = picks.find(p=>p.innings===target?.innings && p.over===target.over)
  async function choose(bucket:string) {
    if (!session || !target || busy) return
    setBusy(true)
    setError("")
    try {
      await api(demo+"predictions",{...target,bucket},session)
      setReload(n=>n+1)
    } catch (err) { setError((err as Error).message) }
    finally {setBusy(false)}
  }
  return <section className="activity">
    <div className="row"><h2>Predict runs</h2>
      {m.cycle>1 && <button disabled={busy} onClick={()=>{setPrevious(!previous);setPicks([])}}>
        {previous?"Live game":"Previous game"}</button>}</div>
    {!previous && (target ? <>
      <p className="hint">Innings {target.innings} · Over {target.over} · Includes extras</p>
      <div className="choices">{["0-5","6-10","11+"].map(bucket=><button key={bucket}
        aria-pressed={picked?.bucket===bucket} disabled={!session || busy || !!picked || !connected || loading}
        onClick={()=>choose(bucket)}>{bucket.replace("-","–")}</button>)}</div>
      <p role="status" className="hint">{!session ? "Sign in to make a pick." : picked ? "Pick saved. Watch the over to see your points." :
        "One pick. Get 10 points for a match or 3 for the next range."}</p>
    </> : <p className="hint">Picks reopen when the next innings begins.</p>)}
    {error && <p className="error" role="alert">{error} <button onClick={()=>setReload(n=>n+1)}>Refresh</button></p>}
    {session && picks.length>0 && <>
      <h3>Your picks</h3>
      {picks.slice().reverse().map(p=><div className="entry row" key={p.innings+"-"+p.over}>
        <span>Inn {p.innings} · Over {p.over}</span><b>{p.bucket}</b>
        <span>{p.points===null?p.status:p.points+" pts"}</span>
      </div>)}
    </>}
    <h3>Leaderboard · Game {cycle}</h3>
    {ranking?.leaderboard.map(row=><div className="entry row" key={row.userId}>
      <span>#{row.rank}　{row.name}{session?.user.id===row.userId?" (you)":""}</span><b>{row.points} pts</b>
    </div>)}
    {!ranking?.leaderboard.length && <p className="hint">{loading ? "Loading standings…" : "No settled picks yet."}</p>}
  </section>
}
