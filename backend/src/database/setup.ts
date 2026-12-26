import { connect, initialize } from "./index.ts"

const pool = connect()
try {
  await initialize(pool)
  console.log("Schema and demo are ready")
} finally {
  await pool.end()
}
