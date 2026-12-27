import type { Snapshot } from "./match"

const storeName = "public"
function open() {
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open("krikbuzz-match",1)
    request.onupgradeneeded=()=>request.result.createObjectStore(storeName)
    request.onsuccess=()=>resolve(request.result)
    request.onerror=()=>reject(request.error)
    request.onblocked=()=>reject(new Error("Storage blocked"))
  })
}

// Persist the public score and contiguous cursor in a single transaction.
export async function saveScore(match:Snapshot) {
  const db=await open()
  try {
    const tx=db.transaction(storeName,"readwrite")
    tx.objectStore(storeName).put(match,"demo")
    await new Promise<void>((resolve,reject)=>{
      tx.oncomplete=()=>resolve()
      tx.onabort=()=>reject(tx.error)
    })
  } finally {db.close()}
}

export async function loadScore():Promise<Snapshot|undefined> {
  const db=await open()
  try {
    const request=db.transaction(storeName).objectStore(storeName).get("demo")
    const m=await new Promise<Snapshot|undefined>((resolve,reject)=>{
      request.onsuccess=()=>resolve(request.result)
      request.onerror=()=>reject(request.error)
    })
    if (m?.id==="demo" && Array.isArray(m.balls) && Array.isArray(m.lineups) &&
        Number.isSafeInteger(m.lastSeq) && m.score && m.lastSeq===(m.balls.at(-1)?.seq??0)) return m
  } finally {db.close()}
}
