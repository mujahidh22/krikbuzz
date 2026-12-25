import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"
import pg from "pg"
import { connect, initialize } from "../packages/database/index.js"

export async function isolatedDatabase(t: TestContext) {
  const admin = connect()
  const name = "test_" + randomUUID().replaceAll("-", "")
  await admin.query("CREATE SCHEMA " + name)
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    options: "-c search_path=" + name
  })
  t.after(async () => {
    await pool.end()
    await admin.query("DROP SCHEMA " + name + " CASCADE")
    await admin.end()
  })
  await initialize(pool)
  return pool
}
