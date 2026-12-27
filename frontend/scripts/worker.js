// The build injects a content version and a closed list of public files.
const prefix = "krikbuzz-shell-"
const shell = prefix+version
self.addEventListener("install",event=>{
  event.waitUntil(caches.open(shell).then(cache=>cache.addAll(files)))
})
self.addEventListener("activate",event=>{
  event.waitUntil((async()=>{
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name!==shell) await caches.delete(name)
    }
    await self.clients.claim()
  })())
})
self.addEventListener("fetch",event=>{
  const req=event.request
  const url=new URL(req.url)
  if (req.method!=="GET" || url.origin!==self.location.origin || req.headers.has("Authorization")) return
  const path=req.mode==="navigate" && url.pathname==="/" ? "/index.html" : url.pathname
  if (!files.includes(path)) return
  event.respondWith(caches.open(shell).then(async cache=>(await cache.match(path))??fetch(req)))
})
