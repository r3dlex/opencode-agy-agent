#!/usr/bin/env node
const delay = Number(process.env.LEAF_TERM_DELAY_MS ?? 0)
if (delay > 0) {
  process.on("SIGTERM", () => setTimeout(() => process.exit(0), delay))
} else if (process.env.LEAF_IGNORE_TERM) {
  process.on("SIGTERM", () => {})
}
setInterval(() => {}, 1000)
