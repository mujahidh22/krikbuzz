import { connect, initialize } from "./index.js"

const pool = connect()
try {
  await initialize(pool)
  console.log("Schema and demo are ready")
} finally {
  await pool.end()
}
