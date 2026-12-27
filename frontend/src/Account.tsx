import { useRef, useState } from "react"
import { api, type Session } from "./api"

export function Account({session, change, offline}: {offline:boolean;session?:Session; change:(session?:Session)=>void}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [signup, setSignup] = useState(false)
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState("")
  return <>
    <button className="account" disabled={offline} onClick={() => {setError(""); dialog.current?.showModal()}}>
      {session?.user.name ?? "Sign in"}
    </button>
    <dialog ref={dialog} aria-labelledby="account-title">
      <div className="row">
        <h2 id="account-title">{session ? "Your account" : signup ? "Create account" : "Sign in"}</h2>
        <button aria-label="Close" onClick={()=>dialog.current?.close()}>×</button>
      </div>
      <form onSubmit={async e => {
        e.preventDefault()
        const form = e.currentTarget
        const data = Object.fromEntries(new FormData(form))
        setBusy(true)
        setError("")
        try {
          if (session) {
            await api("/auth/logout",{},session)
            change()
          } else {
            change(await api<Session>(signup ? "/auth/signup" : "/auth/login",data))
          }
          form.reset()
          dialog.current?.close()
        } catch (err) {setError((err as Error).message)}
        finally {setBusy(false)}
      }}>
        {session ? <p>Signed in as <b>{session.user.name}</b></p> : <>
          {signup && <label>Display name<input name="name" required maxLength={50} autoComplete="nickname"/></label>}
          <label>Email<input type="email" name="email" required maxLength={254} autoComplete="email"/></label>
          <label>Password<input name="password" type="password" required minLength={8} maxLength={256}
            placeholder="At least 8 characters" autoComplete={signup?"new-password":"current-password"}/></label>
        </>}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" disabled={busy||offline}>{busy ? "Please wait…" : session ? "Sign out" : signup ? "Create account" : "Sign in"}</button>
        {!session && <button type="button" disabled={busy} onClick={()=>{setSignup(!signup); setError("")}}>
          {signup?"Already registered? Sign in":"New here? Create account"}
        </button>}
      </form>
    </dialog>
  </>
}
