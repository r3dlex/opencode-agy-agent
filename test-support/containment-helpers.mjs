import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))

export const fixture = (name) => path.join(here, name)

export const spawnFixture = (name, options = {}) => spawn(process.execPath, [fixture(name)], options)

export const readPids = (file) => JSON.parse(fs.readFileSync(file, "utf8"))

const statOf = (pid) => {
  try {
    return execFileSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).trim()
  } catch {
    return ""
  }
}

const groupHasOnlyZombies = (pgid) => {
  let stats
  try {
    stats = execFileSync("ps", ["-ax", "-o", "pgid=,stat="], { encoding: "utf8" })
      .split("\n")
      .map((line) => line.trim().split(/\s+/))
      .filter((cols) => cols[0] === String(pgid))
      .map((cols) => cols[1])
  } catch {
    return false
  }
  return stats.length > 0 && stats.every((stat) => stat?.startsWith("Z"))
}

const esrch = () => Object.assign(new Error("no such process"), { code: "ESRCH" })

export const liveMemberKill = (pid, signal) => {
  try {
    process.kill(pid, signal)
  } catch (error) {
    if (error?.code === "EPERM") throw esrch()
    throw error
  }
  if (signal === 0 && pid < 0 && process.platform === "linux" && groupHasOnlyZombies(-pid)) throw esrch()
}

export const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  const stat = statOf(pid)
  return stat !== "" && !stat.startsWith("Z")
}

export const waitFor = async (condition, timeoutMs = 5000, pollMs = 10) => {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (condition()) return true
    await new Promise((resolve) => setTimeout(resolve, pollMs))
  }
  return condition()
}

export const waitForFile = (file, timeoutMs = 5000) =>
  waitFor(() => {
    try {
      JSON.parse(fs.readFileSync(file, "utf8"))
      return true
    } catch {
      return false
    }
  }, timeoutMs)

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
