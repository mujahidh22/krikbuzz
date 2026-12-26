import type { Pool } from "pg"
import { argon2, createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { Problem } from "../contracts/validation.ts"
import { transaction } from "./index.ts"

export type User = { id: string; email: string; name: string; role: "fan" | "admin" }

function derive(message: string, nonce: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    argon2("argon2id", { message, nonce, memory: 65536, passes: 3, parallelism: 1, tagLength: 32 },
      (err, key) => err ? reject(err) : resolve(key))
  })
}
const digest = (token: string) => createHash("sha256").update(token).digest()

export async function account(db: Pool, email: string, password: string, name?: string) {
  const row = name ? undefined : (await db.query(
    "SELECT id,password_hash FROM users WHERE email=$1", [email])).rows[0]
  const salt = row ? Buffer.from(row.password_hash.split(":")[1], "hex") : randomBytes(16)
  const key = await derive(password, salt)
  if (!name && (!row || !timingSafeEqual(key, Buffer.from(row.password_hash.split(":")[2], "hex"))))
    throw new Problem(401,"BAD_LOGIN","Incorrect email or password.")
  return transaction(db, async client => {
    const user = name ? (await client.query<User>(
      `INSERT INTO users(email,name,password_hash) VALUES ($1,$2,$3)
       ON CONFLICT (email) DO NOTHING RETURNING id,email,name,role`,
      [email, name, "argon2id-v1:" + salt.toString("hex") + ":" + key.toString("hex")])).rows[0]
      : (await client.query<User>("SELECT id,email,name,role FROM users WHERE id=$1", [row.id])).rows[0]
    if (!user) throw new Problem(409,"DUPLICATE_ACCOUNT","That email is already registered.")
    const token = randomBytes(32).toString("base64url")
    await client.query("INSERT INTO sessions(digest,user_id) VALUES ($1,$2)", [digest(token),user.id])
    return { token, user }
  })
}

export async function authorize(db: Pool, header?: string, admin = false) {
  const token = /^Bearer ([\w-]{43})$/i.exec(header ?? "")?.[1]
  const user = token && (await db.query<User>(
    `SELECT id,email,name,role FROM sessions JOIN users ON users.id=sessions.user_id
     WHERE digest=$1 AND expires_at>now()`, [digest(token)])).rows[0]
  if (!user) throw new Problem(401,"AUTH_REQUIRED","Sign in to continue.")
  if (admin && user.role !== "admin") throw new Problem(403,"ADMIN_ONLY","Administrator access required.")
  return user
}

export async function logout(db: Pool, header?: string) {
  await authorize(db,header)
  await db.query("DELETE FROM sessions WHERE digest=$1",[digest(header!.slice(7))])
}
