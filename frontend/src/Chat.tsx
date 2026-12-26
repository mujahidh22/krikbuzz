import { useEffect, useState } from "react"
import { api, demo, type Session } from "./api"

export type Message = {id:string; name:string; text:string; sentAt:string}
export function mergeMessages(old:Message[], incoming:Message[]) {
  const merged = new Map([...old,...incoming].map(m=>[m.id,m]))
  return [...merged.values()].sort((a,b)=>Number(a.id)-Number(b.id)).slice(-50)
}

export function Chat({messages,session,revision,visible,connected}:{
  messages:Message[];session?:Session;revision:number;visible:boolean;connected:boolean
}) {
  const [history,setHistory] = useState<Message[]>([])
  const [enabled,setEnabled] = useState<boolean>()
  const [error,setError] = useState("")
  const [draft,setDraft] = useState("")
  const [busy,setBusy] = useState(false)
  const [seconds,setSeconds] = useState(0)
  useEffect(()=>{
    if (!seconds) return
    const timer = setTimeout(()=>setSeconds(n=>n-1),1000)
    return ()=>clearTimeout(timer)
  },[seconds])
  const [retry,setRetry] = useState(0)
  useEffect(()=>{
    if (!visible) return
    let stale = false
    api<{messages:Message[];moderationConfigured:boolean}>(demo+"chat").then(data=>{
      if (stale) return
      setHistory(data.messages)
      setEnabled(data.moderationConfigured)
    }).catch(err=>{if (!stale) setError(err.message)})
    return ()=>{stale=true}
  },[revision,retry,visible])
  const list = mergeMessages(history,messages).reverse()
  return <section className="activity">
    <h2>Fan chat</h2>
    <p className="hint">{enabled===false?"Chat is read-only until moderation is configured.":
      !session?"Sign in to join the conversation.":"Keep it friendly. Up to five messages in ten seconds."}</p>
    <form onSubmit={async e=>{
      e.preventDefault()
      setBusy(true)
      setError("")
      try {
        const message = await api<Message>(demo+"chat",{text:draft},session)
        setHistory(old=>mergeMessages(old,[message]))
        setDraft("")
      } catch (err) {
        setSeconds((err as {retryAfter?:number}).retryAfter ?? 0)
        setError((err as Error).message)
      }
      finally {setBusy(false)}
    }}>
      <label>Message<textarea maxLength={400} rows={2} placeholder="Share your take…" value={draft}
        onChange={e=>setDraft(e.target.value)} disabled={busy} required/></label>
      <button className="primary" disabled={!session || !draft.trim() || !enabled || busy || seconds>0 || !connected}>
        {busy?"Checking message…":seconds?"Retry in "+seconds+"s":"Send message"}</button>
    </form>
    {error && <p className="error" role="alert">{error} <button onClick={()=>{setError("");setRetry(n=>n+1)}}>Refresh</button></p>}
    <h3>Latest messages</h3>
    {!list.length && <p className="hint">{enabled===undefined?"Loading chat…":"No messages yet."}</p>}
    {list.map(message=><div className="entry" key={message.id}>
      <div className="row"><b>{message.name}</b>
        <time dateTime={message.sentAt}>{new Date(message.sentAt).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</time>
      </div><p>{message.text}</p></div>)}
  </section>
}
