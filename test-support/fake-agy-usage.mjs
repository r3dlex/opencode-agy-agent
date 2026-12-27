#!/usr/bin/env node
import { spawnLeaf } from "./tree-spawn.mjs"

if (process.env.USAGE_PID_FILE) spawnLeaf(process.env.USAGE_PID_FILE)
if (process.env.USAGE_HANG) {
  setInterval(() => {}, 1000)
} else {
  const payload = { status: "SUCCESS", command: { name: "usage", data: { groups: [{ name: "Gemini", buckets: [{ window: "5h", remaining_fraction: 0.5 }] }] } } }
  process.stdout.write(`${JSON.stringify(payload)}\n`)
}
