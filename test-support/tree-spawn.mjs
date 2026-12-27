import { spawn } from "node:child_process"
import fs from "node:fs"
import { fileURLToPath } from "node:url"

export function spawnLeaf(pidFile) {
  const leaf = fileURLToPath(new URL("./fake-agy-leaf.mjs", import.meta.url))
  const child = spawn(process.execPath, [leaf], { stdio: "ignore" })
  if (pidFile) fs.writeFileSync(pidFile, JSON.stringify({ root: process.pid, leaf: child.pid }))
  return child
}
