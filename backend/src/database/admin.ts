import { connect } from "./index.ts"

const [email, role] = process.argv.slice(2)
if (!email || !["admin","fan"].includes(role)) throw new Error("Usage: npm run role -- email admin|fan")
const pool = connect()
try {
  const result = await pool.query("UPDATE users SET role=$1 WHERE email=$2", [role,email.trim().toLowerCase()])
  if (!result.rowCount) throw new Error("No such account")
  console.log("Role updated to", role)
} finally {
  await pool.end()
}
