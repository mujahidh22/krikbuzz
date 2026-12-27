import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { runInNewContext } from "node:vm"

function worker() {
  const handlers: Record<string,(event:object)=>void>={}
  const notifications:{title:string;tag:string;body:string}[]=[]
  const requests:string[]=[]
  const self={
    location:{origin:"https://match.test"},
    addEventListener:(name:string,listener:(event:object)=>void)=>{handlers[name]=listener},
    registration:{
      pushManager:{getSubscription:async()=>({endpoint:"private device URL"})},
      showNotification:async(title:string,options:{body:string;tag:string})=>notifications.push({title,...options})
    }
  }
  const fetch=async(path:string,options:RequestInit)=>{
    requests.push(path)
    assert.equal(options.method,"POST")
    assert.equal(options.cache,"no-store")
    assert.deepEqual(JSON.parse(options.body as string),{endpoint:"private device URL"})
    return Response.json({alerts:[{seq:17,player:"A. Rao",bowler:"S. Khan",runs:26,wickets:2}]})
  }
  for (const file of ["worker.js","notifications.js"]) runInNewContext(
    readFileSync(new URL("../scripts/"+file,import.meta.url),"utf8"),
    {self,fetch,AbortSignal,URL,files:["/index.html","/assets/build.js"],version:"test"})
  return {handlers,notifications,requests}
}

test("worker never intercepts API, private, cross-origin or non-GET requests",()=>{
  const {handlers}=worker()
  const ignore=(request:Request)=>handlers.fetch({request,respondWith(){assert.fail("Private request was intercepted")}})
  ignore(new Request("https://match.test/api/matches/demo/snapshot"))
  ignore(new Request("https://match.test/assets/build.js",{headers:{Authorization:"Bearer test"}}))
  ignore(new Request("https://other.test/index.html"))
  ignore(new Request("https://match.test/index.html",{method:"POST"}))
})

test("an empty push wakes the worker and shows the stored dismissal with its sequence tag",async()=>{
  const {handlers,notifications,requests}=worker()
  let done:Promise<void>|undefined
  handlers.push({waitUntil(p:Promise<void>){done=p}})
  assert(done)
  await done
  assert.deepEqual(requests,["/api/matches/demo/notifications/inbox"])
  assert.equal(notifications.length,1)
  assert.equal(notifications[0].tag,"demo-wicket-17")
  assert.equal(notifications[0].title,"Wicket! A. Rao is out")
  assert.match(notifications[0].body,/S\. Khan.*26\/2/)
})
