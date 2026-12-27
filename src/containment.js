const POSIX_PLATFORMS = new Set(["darwin", "linux"])

export class ContainmentError extends Error {
  constructor(message) {
    super(message)
    this.name = "ContainmentError"
  }
}

export class TeardownError extends Error {
  constructor(message) {
    super(message)
    this.name = "TeardownError"
  }
}

export function createContainment({
  platform = process.platform,
  kill = (pid, signal) => process.kill(pid, signal),
  win32 = undefined,
  termGraceMs = 250,
  killTimeoutMs = 5_000,
  pollMs = 15,
} = {}) {
  const posix = POSIX_PLATFORMS.has(platform)
  const trees = new Map()
  const pending = new Set()

  function spawnOptions() {
    if (posix) return { detached: true }
    if (platform === "win32") {
      if (!win32) throw new ContainmentError("win32 containment requires an injected job ownership handler")
      return { windowsHide: true }
    }
    throw new ContainmentError(`unsupported platform for containment: ${platform}`)
  }

  function spawned(child) {
    return new Promise((resolve, reject) => {
      child.once("spawn", resolve)
      child.once("error", reject)
    })
  }

  async function establish(record) {
    const child = record.child
    if (typeof child.pid !== "number") await spawned(child)
    if (record.kind === "posix") {
      try {
        kill(-child.pid, 0)
      } catch (error) {
        throw new ContainmentError(`process group ${child.pid} could not be verified: ${error?.message ?? error}`)
      }
      record.pgid = child.pid
      return record
    }
    if (!win32) throw new ContainmentError("win32 containment requires an injected job ownership handler")
    win32.adopt(child)
    record.pid = child.pid
    return record
  }

  async function contain(child) {
    const kind = posix ? "posix" : platform === "win32" ? "win32" : undefined
    if (!kind) throw new ContainmentError(`unsupported platform for containment: ${platform}`)
    const existing = trees.get(child)
    if (existing) return existing.ready
    const record = { kind, child, pgid: undefined, pid: undefined, ready: undefined, teardown: undefined }
    trees.set(child, record)
    record.ready = establish(record)
    return record.ready
  }

  function aliveRecord(record) {
    if (record.kind === "posix") {
      try {
        kill(-record.pgid, 0)
        return true
      } catch (error) {
        if (error?.code === "ESRCH") return false
        throw error
      }
    }
    return win32.alive(record.pid)
  }

  function signalRecord(record, signal) {
    if (record.kind === "posix") {
      try {
        kill(-record.pgid, signal)
      } catch (error) {
        if (error?.code !== "ESRCH") throw error
      }
      return
    }
    win32.killTree(record.pid, signal)
  }

  async function runTeardown(record) {
    const result = { confirmed: false, error: undefined }
    try {
      if (!aliveRecord(record)) {
        result.confirmed = true
        return result
      }
      signalRecord(record, "SIGTERM")
      const termDeadline = Date.now() + termGraceMs
      while (Date.now() < termDeadline) {
        if (!aliveRecord(record)) {
          result.confirmed = true
          return result
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs))
      }
      signalRecord(record, "SIGKILL")
      const killDeadline = Date.now() + killTimeoutMs
      while (Date.now() < killDeadline) {
        if (!aliveRecord(record)) {
          result.confirmed = true
          return result
        }
        await new Promise((resolve) => setTimeout(resolve, pollMs))
      }
      result.error = new TeardownError(`process tree ${record.pgid ?? record.pid} survived SIGKILL for ${killTimeoutMs} ms`)
    } catch (error) {
      result.error = error
    }
    return result
  }

  function confirmTeardown(child) {
    const record = trees.get(child)
    if (record?.teardown) return record.teardown
    const ready = record ? record.ready : Promise.reject(new ContainmentError("child was never contained"))
    const promise = ready
      .then(
        () => runTeardown(record),
        (error) => (error instanceof ContainmentError ? { confirmed: false, error } : { confirmed: true }),
      )
      .then((result) => {
        if (result.confirmed) pending.delete(promise)
        return result
      })
    pending.add(promise)
    if (record) record.teardown = promise
    return promise
  }

  async function waitForTeardowns() {
    const snapshot = [...pending]
    if (snapshot.length === 0) return
    const results = await Promise.all(snapshot)
    const unconfirmed = results.find((result) => !result.confirmed)
    if (unconfirmed) throw new TeardownError(unconfirmed.error?.message ?? "a previous process tree teardown is unconfirmed")
  }

  function attempt(fn) {
    try {
      fn()
      return true
    } catch {
      return false
    }
  }

  function abandon(child) {
    const record = trees.get(child)
    const targets = []
    if (record?.kind === "posix" && record.pgid !== undefined) targets.push([-record.pgid, "group"])
    if (record?.kind === "win32" && record.pid !== undefined) targets.push([record.pid, "job"])
    if (typeof child.pid === "number") targets.push([child.pid, "root"])
    for (const [target, kind] of targets) {
      attempt(() => (kind === "job" ? win32.killTree(target) : kill(target, "SIGKILL")))
    }
  }

  return { platform, spawnOptions, contain, confirmTeardown, waitForTeardowns, abandon }
}

export const runtimeContainment = createContainment()
