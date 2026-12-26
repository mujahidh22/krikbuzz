export const health = { status: "ok" } as const
export const demo = { id: "demo", teams: ["Mumbai Waves", "Delhi Kites"] } as const

export function parseCursor(value: unknown): number | null {
  if (value === undefined) return 0
  if (typeof value !== "string" || !/^[0-9]+$/.test(value)) return null
  const cursor = Number(value)
  return Number.isSafeInteger(cursor) ? cursor : null
}
