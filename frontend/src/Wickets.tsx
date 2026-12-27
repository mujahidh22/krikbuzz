import { useEffect, useState } from "react"
import { api, demo, type Session } from "./api"

const path=demo+"notifications"
const supported=import.meta.env.PROD && "PushManager" in window &&
  "Notification" in window && "serviceWorker" in navigator

export function Wickets({session,live}:{session?:Session; live:boolean}) {
  const [subscription,setSubscription]=useState<PushSubscription|null>(null)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState("")
  useEffect(()=>{
    if (!supported) return
    let stopped=false
    void navigator.serviceWorker.ready.then(reg=>reg.pushManager.getSubscription()).then(value=>{
      if (!stopped) {setSubscription(value);setReady(true)}
    }).catch(()=>setNotice("Wicket alerts are unavailable on this device."))
    return ()=>{stopped=true}
  },[])
  if (!supported || (!ready && !notice)) return null

  async function toggle() {
    setNotice("")
    setBusy(true)
    try {
      if (subscription) {
        await api(path+"/disable",{endpoint:subscription.endpoint})
        await subscription.unsubscribe()
        setSubscription(null)
        setNotice("Wicket alerts are off.")
      } else if (session) {
        if (await Notification.requestPermission()!=="granted") {
          setNotice("Notifications are off. Check your browser permissions.")
          return
        }
        const {publicKey}=await api<{publicKey:string}>(path)
        const applicationServerKey=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0))
        const reg=await navigator.serviceWorker.ready
        const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey})
        try {await api(path,{endpoint:sub.endpoint},session)}
        catch (err) {await sub.unsubscribe();throw err}
        setSubscription(sub)
        setNotice("Alerts stay on this device after you sign out.")
      }
    } catch {
      setNotice("Couldn’t change alerts. Check your connection and notification permissions.")
    } finally {setBusy(false)}
  }

  return <div className="alerts">
    <button type="button" disabled={!live || busy || (!session && !subscription)}
      aria-pressed={!!subscription} onClick={toggle}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <path d="M5 10a7 7 0 1 1 14 0v4l2 3H3l2-3zM9 20a4 4 0 0 0 6 0"/>
      </svg>Wicket alerts
    </button>
    <small role="status">{notice || (subscription?"On for this device":session?"Get notified when a wicket falls.":"Sign in to enable alerts.")}</small>
  </div>
}
