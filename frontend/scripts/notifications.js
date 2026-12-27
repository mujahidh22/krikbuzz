// An authenticated, empty Web Push wakes this worker. The endpoint stays out
// of the query string, browser storage and caches. No fan session is needed.
async function notifyWickets() {
  const subscription=await self.registration.pushManager.getSubscription()
  if (!subscription) return
  try {
    const response=await fetch("/api/matches/demo/notifications/inbox",{
      method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
      body:JSON.stringify({endpoint:subscription.endpoint}),signal:AbortSignal.timeout(6000)
    })
    if (!response.ok) throw new Error("Inbox unavailable")
    const {alerts}=await response.json()
    for (const a of alerts) {
      await self.registration.showNotification("Wicket! "+a.player+" is out",{
        body:"Bowled by "+a.bowler+" · "+a.runs+"/"+a.wickets,
        tag:"demo-wicket-"+a.seq,icon:"/ball-192.png"
      })
    }
  } catch {
    await self.registration.showNotification("Wicket in the demo match",{
      body:"Open Krikbuzz Live to check the score.",tag:"demo-wicket",icon:"/ball-192.png"
    })
  }
}
self.addEventListener("push",event=>event.waitUntil(notifyWickets()))
self.addEventListener("notificationclick",event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window"})
    const match=clients.find(c=>new URL(c.url).pathname==="/")
    if (match) return match.focus()
    return self.clients.openWindow("/")
  })())
})
