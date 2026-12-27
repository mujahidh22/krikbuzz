import { Voice } from "./Voice"
import { useState } from "react"
import { api, demo } from "./api"

type Answer = {answer:string;asOfSeq:number;cycle:number}
export function Ask({connected}:{connected:boolean}) {
  const [question,setQuestion] = useState("")
  const [result,setResult] = useState<Answer>()
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState("")
  function edit(value:string) {setQuestion(value);setResult(undefined);setError("")}
  return <section className="activity">
    <h2>Ask the match</h2>
    <p className="hint">Answers use this game’s recorded deliveries.</p>
    <form onSubmit={async e=>{
      e.preventDefault()
      setError("")
      setBusy(true)
      try {setResult(await api<Answer>(demo+"ask",{question}))}
      catch(err){setError((err as Error).message)}
      finally {setBusy(false)}
    }}>
      <label>Your question<input value={question} onChange={e=>edit(e.target.value)} required
        maxLength={240} disabled={busy} placeholder="Who is the top scorer?"/></label>
      <Voice active={connected && !busy} onText={edit}/>
      <button className="primary" disabled={!connected || !question.trim() || busy}>{busy?"Checking the scorecard…":"Ask"}</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    <div role="status">{result && <div className="answer">
      <b>{result.answer}</b><p className="hint">Game {result.cycle} · Through delivery #{result.asOfSeq}</p>
    </div>}</div>
    <h3>Try a question</h3>
    <div className="questions">{["Who is the top scorer?","What is the run rate?","Who got out?","How many runs came off the last over?","How many runs are needed?"].map(q=>
      <button key={q} disabled={busy} onClick={()=>edit(q)}>{q}</button>)}</div>
  </section>
}
