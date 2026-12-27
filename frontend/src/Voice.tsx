import { useEffect, useRef, useState } from "react"

type SpeechInput = {
  lang:string
  interimResults:boolean
  onresult: (event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void
  onerror: (event:{error:string})=>void
  onend: ()=>void
  start: ()=>void
  abort: ()=>void
}
type Constructor = new()=>SpeechInput
const browser=window as Window & {SpeechRecognition?:Constructor;webkitSpeechRecognition?:Constructor}
const Recognition=browser.SpeechRecognition??browser.webkitSpeechRecognition

export function Voice({active,onText}:{active:boolean;onText:(s:string)=>void}) {
  const current=useRef<SpeechInput|null>(null)
  const [listening,setListening]=useState(false)
  const [message,setMessage]=useState("")
  function stop() {
    const old=current.current
    current.current=null
    old?.abort()
    setListening(false)
  }
  useEffect(()=>{
    if (!active) {stop();setMessage("")}
    return ()=>{
      const old=current.current
      current.current=null
      old?.abort()
    }
  },[active])
  if (!Recognition) return <p className="hint">Voice input is unavailable in this browser. Type your question above.</p>
  function toggle(){
    if (current.current) {stop();setMessage("Voice input cancelled.");return}
    try {
      const rec=new Recognition!()
      rec.lang="en-IN"
      rec.interimResults=false
      current.current=rec
      rec.onresult=e=>{
        if(current.current!==rec)return
        const text=e.results[0]?.[0]?.transcript.trim()
        if (text) {onText(text.slice(0,240));setMessage("Review the text and select Ask.")}
        else setMessage("No speech detected. Try again or type your question.")
      }
      rec.onerror=e=>{
        if(current.current!==rec)return
        setMessage(e.error==="not-allowed" || e.error==="service-not-allowed" ?
          "Microphone access denied. Type your question instead." : "Couldn’t hear you. Try again or type your question.")
        stop()
      }
      rec.onend=()=>{
        if(current.current===rec){current.current=null;setListening(false)}
      }
      setListening(true)
      setMessage("")
      rec.start()
    } catch {stop();setMessage("Voice unavailable. Type your question instead.")}
  }
  return <div className="voice">
    <button type="button" onClick={toggle} disabled={!active} aria-pressed={listening}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>
      </svg>{listening?"Cancel recording":"Speak"}
    </button>
    <small role="status">{listening?"Listening…":message||"Your browser may send audio to its speech service."}</small>
  </div>
}
