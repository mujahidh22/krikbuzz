export type Session = { token: string; user: { id: string; name: string; role: "admin" | "fan" } }
export const demo = "/matches/demo/"

export async function api<T>(path: string, body?: unknown, session?: Session): Promise<T> {
  let response: Response
  try {
    response = await fetch("/api"+path, {
      method: body === undefined ? "GET" : "POST",
      cache:"no-store", signal:AbortSignal.timeout(15000),
      headers:{ "Content-Type":"application/json", ...(session ? {Authorization:"Bearer "+session.token} : {}) },
      body:JSON.stringify(body)
    })
  } catch {
    throw new Error("Connection lost. Check your connection and try again.")
  }
  if (response.status===204) return undefined as T
  const result = await response.json().catch(()=>null)
  if (response.status===401 && session) window.dispatchEvent(new Event("session-expired"))
  if (!response.ok || !result) {
    const message = result?.error?.message ?? "Couldn’t reach the match. Try again."
    throw Object.assign(new Error(message),{retryAfter:Number(response.headers.get("Retry-After"))})
  }
  return result as T
}
