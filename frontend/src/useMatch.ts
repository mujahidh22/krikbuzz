import { useEffect, useState } from "react"
import { loadScore, saveScore } from "./offline"
import type { Ball, Snapshot, Summary } from "./match"

import { mergeMessages, type Message } from "./Chat"
import type { Board } from "./Predictions"
import { applyBall, mergeSummaries } from "./feed"
import { synchronize } from "./recovery"

export function useMatch() {
  const [match, setMatch] = useState<Snapshot>()
  const [storageError,setStorageError] = useState(false)
  useEffect(()=>{
    if (match) void saveScore(match).catch(()=>setStorageError(true))
  },[match])
  const [messages,setMessages] = useState<Message[]>([])
  const [board,setBoard] = useState<Board>()
  const [revision,setRevision] = useState(0)
  const [status, setStatus] = useState("Connecting")
  useEffect(() => {
    let current: Snapshot | undefined
    let ws: WebSocket | undefined
    let timer: number
    const early = new Map<number,string>()
    function patch(seq:number,text:string) {
      if (!current) return
      if (seq>current.lastSeq) {
        if (early.size>=80) early.delete(early.keys().next().value!)
        early.set(seq,text)
      } else {
        current = {...current,balls:current.balls.map(b=>b.seq===seq?{...b,commentary:text}:b)}
        setMatch(current)
      }
    }
    let stopped = false
    let failures = 0
    let lastSeen = Date.now()
    let serverOffset = 0
    let attempt = 0
    const offline = () => {
      attempt++
      clearTimeout(timer)
      const socket = ws
      ws = undefined
      socket?.close()
      setStatus("Offline")
    }
    const retry = () => {
      if (stopped) return
      if (!navigator.onLine) return offline()
      setStatus("Reconnecting")
      clearTimeout(timer)
      timer = window.setTimeout(connect, Math.min(10000, 500 * 2 ** failures++) + Math.random()*300)
    }

    async function connect() {
      if (stopped) return
      const id = ++attempt
      try {
        if (!navigator.onLine) return offline()
        const restored = await synchronize(current, path => fetch(path, {
          cache: "no-store", signal: AbortSignal.timeout(10000)
        }))
        if (stopped || id!==attempt) return
        current = restored
        setMatch(current)
        const scheme = location.protocol === "https:" ? "wss:" : "ws:"
        const client = new WebSocket(scheme + "//" + location.host + "/ws?matchId=demo&since=" + current.lastSeq)
        ws = client
        client.onopen = () => {
          if (client !== ws || stopped) return
          // A line may have been published after the snapshot and before subscription.
          void fetch("/api/matches/demo/snapshot",{cache:"no-store",signal:AbortSignal.timeout(6000)})
            .then(async response=>{
              if (!response.ok) return
              const receivedAt=Date.now()
              const data = await response.json() as Snapshot
              if (client!==ws || stopped) return
              if (!current) return
              const serverTime = Number(response.headers.get("X-Server-Time"))
              if (serverTime>0) serverOffset=serverTime-receivedAt
              const lines=new Map(data.balls.filter(b=>b.commentary).map(b=>[b.seq,b.commentary]))
              current={...current,balls:current.balls.map(b=>lines.has(b.seq)?{...b,commentary:lines.get(b.seq)}:b)}
              for(const [seq,line] of lines) if(seq>current.lastSeq && line) patch(seq,line)
              current=mergeSummaries(current,data.summaries??[])
              setMatch(current)
            }).catch(()=>{})
          setRevision(n=>n+1)
          setStatus("Syncing")
          lastSeen = Date.now()
        }
        client.onmessage = ({ data }) => {
          if (!current || stopped || client !== ws) return
          try {
            const ball = JSON.parse(data) as Ball | (Summary & {type:"innings_summary"}) | {type:"commentary";text:string;ballSeq:number} | {type:"chat";message:Message} | (Board & {type:"leaderboard"})
            if (ball.type==="innings_summary") {
              current=mergeSummaries(current,[ball])
              setMatch(current)
              return
            }
            if (ball.type==="commentary") return patch(ball.ballSeq,ball.text)
            if (ball.type==="chat") {
              setMessages(old=>mergeMessages(old,[ball.message]))
              return
            }
            if (ball.type==="leaderboard") {
              setBoard(old=>old && old.closingSeq>=ball.closingSeq ? old : ball)
              return
            }
            if (ball.type !== "ball") return
            current = applyBall(current, ball)
            const line = early.get(ball.seq)
            if (line) {patch(ball.seq,line);early.delete(ball.seq)}
            lastSeen = Date.now()
            failures = 0
            setMatch(current)
            setStatus(lastSeen + serverOffset - Date.parse(ball.recordedAt) > 5000 ? "Syncing" : "Live")
          } catch {
            client.close()
          }
        }
        client.onclose = () => {
          if (client === ws) retry()
        }
      } catch {
        if (id===attempt) retry()
      }
    }
    const online = () => {
      if (ws?.readyState===WebSocket.OPEN) return
      clearTimeout(timer)
      setStatus("Reconnecting")
      void connect()
    }
    window.addEventListener("offline",offline)
    window.addEventListener("online",online)
    const watchdog = setInterval(() => {
      if (ws?.readyState === WebSocket.OPEN && Date.now() - lastSeen > 7500) ws.close()
    }, 1500)
    void loadScore().catch(()=>undefined).then(saved=>{
      if (stopped || attempt) return
      if (saved) {
        // A cold online start can be days behind. Keep the saved card visible
        // until the current snapshot arrives, without fetching days of replay.
        if (!navigator.onLine) current=saved
        setMatch(saved)
      }
      void connect()
    })
    return () => {
      stopped = true
      window.removeEventListener('offline',offline)
      window.removeEventListener('online',online)
      clearInterval(watchdog)
      clearTimeout(timer)
      ws?.close()
    }
  }, [])
  return { match, status, board, revision, messages, storageError }
}
