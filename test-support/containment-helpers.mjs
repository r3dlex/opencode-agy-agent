import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))

export const fixture = (name) => path.join(here, name)

export const spawnFixture = (name, options = {}) => spawn(process.execPath, [fixture(name)], options)

export const readPids = (file) => JSON.parse(fs.readFileSync(file, "utf8"))

export const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export const waitFor = async (condition, timeoutMs = 5000, pollMs = 10) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (condition()) return true
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }
  return condition()
}

export const waitForFile = (file, timeoutMs = 5000) => waitFor(() => fs.existsSync(file), timeoutMs)

export const waitForGone = (pid, timeoutMs = 5000) => waitFor(() => !isAlive(pid), timeoutMs)

export const tempPidFile = (t, prefix) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  const file = path.join(dir, "pids.json")
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  return file
}

export const reapTree = (file) => {
  let pids
  try {
    pids = readPids(file)
  } catch {
    return
  }
  for (const pid of [pids.root, pids.leaf]) {
    for (const target of [-pid, pid]) {
      try {
        process.kill(target, "SIGKILL")
      } catch {
        continue
      }
    }
  }
}

export const fakeContainment = (overrides = {}) => ({
  spawnOptions: () => ({ detached: true }),
  waitForTeardowns: async () => {},
  contain: async () => {},
  confirmTeardown: async () => ({ confirmed: true }),
  abandon: () => {},
  ...overrides,
})
