import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import pg from "pg"
import { connect, initialize } from "../src/database/index.ts"

export async function isolatedDatabase(t: TestContext) {
  const admin = connect()
  const name = "test_" + randomUUID().replaceAll("-", "")
  await admin.query("CREATE SCHEMA " + name)
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: "-c search_path=" + name
  })
  // Node runs test.after callbacks in registration order. Close dependents first.
  const cleanup: Array<()=>void> = []
  t.after(async () => {
    for (const stop of cleanup.reverse()) stop()
    await pool.end()
    await admin.query("DROP SCHEMA " + name + " CASCADE")
    await admin.end()
  })
  await initialize(pool)
  return Object.assign(pool,{beforeEnd(stop:()=>void){cleanup.push(stop)}})
}
