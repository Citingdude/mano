/** The current time in unix seconds, the format the database stores */
export function now(): number {
  return Math.floor(Date.now() / 1000)
}
