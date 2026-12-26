import test from "node:test"
import assert from "node:assert/strict"
import { demoPath, fixture } from "./http.ts"
import { head } from "../src/database/matches.ts"

test("account lifecycle, server roles and a single manual commit", async t => {
  const {db,api,base} = await fixture(t)
  const simulate = demoPath+"simulate"
  const data = {email:" Fan@Example.Test ",name:"Fan",password:"local-test"}
  assert.equal((await api("auth/signup",{...data,role:"admin"})).status,400)
  const response = await api("auth/signup",data)
  const {user,token} = await response.json()
  assert.deepEqual(user,{id:user.id,email:"fan@example.test",name:"Fan",role:"fan"})
  assert.equal((await api("auth/signup",{...data,email:user.email})).status,409)
  assert.equal((await api("auth/login",{...data,password:"wrong password"})).status,401)
  const login = await (await api("auth/login",data)).json()
  assert.deepEqual(login.user,user)
  assert.notEqual(login.token,token)
  assert.equal((await api(simulate,{})).status,401)
  assert.equal((await api(simulate,{role:"admin"},token)).status,403)
  assert.equal(await head(db,"demo"),0)
  await db.query("UPDATE users SET role='admin'")
  const manual = () => fetch(base+"/api/"+simulate,{method:"POST",headers:{Authorization:"Bearer "+token}})
  assert.equal((await (await manual()).json()).seq,1)
  assert.equal((await api("auth/logout",{},token)).status,204)
  assert.equal((await manual()).status,401)
  await db.query("UPDATE sessions SET expires_at=now()")
  assert.equal((await api(simulate,{},login.token)).status,401)
  assert.equal(await head(db,"demo"),1)
  const malformed = await fetch(base+"/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:"{"})
  assert.equal(malformed.status,400)
  for (let i=0; i<20; i++) await api("auth/login",{})
  assert.equal((await api("auth/login",{})).status,429)
})
