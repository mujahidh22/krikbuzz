import type { RequestHandler } from "express"

export class Problem extends Error {
  status: number
  code: string
  retry?: number
  constructor(status: number, code: string, message: string, retry?: number) {
    super(message)
    this.status = status
    this.code = code
    this.retry = retry
  }
}

export function field(input: unknown, name: string, max: number) {
  if (typeof input !== "string" || !input.trim() || input.length > max || input.includes("\0"))
    throw new Problem(400, "BAD_INPUT", "Enter a valid " + name + ".")
  return input.trim().replace(/\s+/g, " ")
}

// Single-instance budget. The per-account chat limit is enforced in PostgreSQL.
export function throttle(limit: number, duration = 60000): RequestHandler {
  const attempts = new Map<string, number[]>()
  setInterval(() => {
    for (const [ip, times] of attempts) if (times.at(-1)! <= Date.now()-duration) attempts.delete(ip)
  }, duration).unref()
  return (req, _res, next) => {
    const ip = req.ip ?? "unknown"
    const times = (attempts.get(ip) ?? []).filter(time => time > Date.now()-duration)
    if (times.length >= limit) {
      throw new Problem(429, "SLOW_DOWN", "Too many requests. Try again shortly.",
        Math.max(1, Math.ceil((times[0]+duration-Date.now())/1000)))
    }
    times.push(Date.now())
    attempts.set(ip, times)
    next()
  }
}
