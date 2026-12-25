import { readdir, readFile } from "node:fs/promises"
import pg, { type Pool, type PoolClient } from "pg"
import { demo } from "../contracts/index.js"

export function connect() {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("DATABASE_URL is required")
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: 5000 })
  pool.on("error", e => console.error("Idle database connection failed", e.message))
  return pool
}

export async function transaction<T>(pool: Pool, fn: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    const result = await fn(client)
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function initialize(pool: Pool) {
  const dir = "db/migrations"
  const migrations = (await readdir(dir)).filter(f => f.endsWith(".sql")).sort()
  await transaction(pool, async client => {
    // Serialize startup across API replicas, including the first schema creation.
    await client.query("SELECT pg_advisory_xact_lock(6599761)")
    await client.query("CREATE TABLE IF NOT EXISTS schema_migrations (file text PRIMARY KEY)")
    const installed = await client.query("SELECT file FROM schema_migrations")
    for (const file of migrations) {
      if (installed.rows.some(row => row.file === file)) continue
      await client.query(await readFile(dir + "/" + file, "utf8"))
      await client.query("INSERT INTO schema_migrations(file) VALUES ($1)", [file])
    }
    await client.query(
      "INSERT INTO matches(id, teams) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING",
      [demo.id, demo.teams]
    )
  })
}
