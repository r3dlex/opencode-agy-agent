import assert from "node:assert/strict"
import test from "node:test"
import { ContainmentError, TeardownError, createContainment } from "../src/containment.js"
import { isAlive, liveMemberKill, readPids, reapTree, spawnFixture, tempPidFile, waitForFile, waitForGone } from "../test-support/containment-helpers.mjs"

const esrch = () => Object.assign(new Error("no such process"), { code: "ESRCH" })

const treeRun = (t, extraEnv = {}) => {
  const pidFile = tempPidFile(t, "agy-containment-")
  const containment = createContainment({ termGraceMs: 100, killTimeoutMs: 3000, pollMs: 10, kill: liveMemberKill })
  const child = spawnFixture("fake-agy-tree.mjs", {
    ...containment.spawnOptions(),
    stdio: ["pipe", "ignore", "ignore"],
    env: { ...process.env, AGY_TREE_PID_FILE: pidFile, ...extraEnv },
  })
  t.after(() => reapTree(pidFile))
  return { pidFile, containment, child }
}

test("spawnOptions leads a new process group on every supported POSIX platform", () => {
  for (const platform of ["darwin", "linux"]) {
    assert.deepEqual(createContainment({ platform }).spawnOptions(), { detached: true })
  }
})

test("spawnOptions refuses platforms without a containment mechanism", () => {
  assert.throws(() => createContainment({ platform: "freebsd" }).spawnOptions(), ContainmentError)
  assert.throws(() => createContainment({ platform: "win32" }).spawnOptions(), ContainmentError)
  const win32 = { adopt: () => {}, killTree: () => {}, alive: () => false }
  assert.deepEqual(createContainment({ platform: "win32", win32 }).spawnOptions(), { windowsHide: true })
})

test("contain verifies the process group before any protocol byte", async () => {
  const calls = []
  const kill = (pid, signal) => {
    calls.push([pid, signal])
    if (pid === -7000 && signal === 0) return
    throw esrch()
  }
  const containment = createContainment({ platform: "linux", kill })
  await containment.contain({ pid: 7000 })
  assert.deepEqual(calls, [[-7000, 0]])
})

test("contain refuses when the process group cannot be verified", async () => {
  const kill = () => {
    throw Object.assign(new Error("operation not permitted"), { code: "EPERM" })
  }
  const containment = createContainment({ platform: "linux", kill })
  await assert.rejects(containment.contain({ pid: 7001 }), ContainmentError)
})

test("confirmTeardown escalates to SIGKILL and confirms only an empty group", async () => {
  let groupAlive = true
  const signals = []
  const kill = (pid, signal) => {
    if (pid !== -7100) throw esrch()
    if (signal === 0) {
      if (!groupAlive) throw esrch()
      return
    }
    signals.push(signal)
    if (signal === "SIGKILL") groupAlive = false
  }
  const containment = createContainment({ platform: "linux", kill, termGraceMs: 30, killTimeoutMs: 500, pollMs: 5 })
  const child = { pid: 7100 }
  await containment.contain(child)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, true)
  assert.deepEqual(signals, ["SIGTERM", "SIGKILL"])
})

test("root exit is not proof of tree exit while the group still lives", async () => {
  let groupAlive = true
  const targets = []
  const kill = (pid, signal) => {
    targets.push(pid)
    if (pid === 7200) throw esrch()
    if (pid !== -7200) throw esrch()
    if (signal === 0) {
      if (!groupAlive) throw esrch()
      return
    }
    if (signal === "SIGKILL") groupAlive = false
  }
  const containment = createContainment({ platform: "linux", kill, termGraceMs: 30, killTimeoutMs: 500, pollMs: 5 })
  const child = { pid: 7200 }
  await containment.contain(child)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, true)
  assert.deepEqual([...new Set(targets)], [-7200])
})

test("waitForTeardowns refuses a spawn while a previous teardown is unconfirmed", async () => {
  const kill = (pid, signal) => (signal === 0 ? pid : undefined)
  const containment = createContainment({ platform: "linux", kill, termGraceMs: 20, killTimeoutMs: 60, pollMs: 5 })
  const child = { pid: 7400 }
  await containment.contain(child)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, false)
  await assert.rejects(containment.waitForTeardowns(), TeardownError)
})

test("waitForTeardowns waits for a pending teardown before allowing a spawn", async () => {
  let groupAlive = true
  const kill = (pid, signal) => {
    if (pid !== -7500) throw esrch()
    if (signal === 0) {
      if (!groupAlive) throw esrch()
      return
    }
    if (signal === "SIGTERM") setTimeout(() => { groupAlive = false }, 60)
  }
  const containment = createContainment({ platform: "linux", kill, termGraceMs: 500, killTimeoutMs: 500, pollMs: 5 })
  const child = { pid: 7500 }
  await containment.contain(child)
  const teardown = containment.confirmTeardown(child)
  let spawned = false
  const gate = containment.waitForTeardowns().then(() => {
    spawned = true
  })
  await new Promise((resolve) => setTimeout(resolve, 25))
  assert.equal(spawned, false)
  await gate
  assert.equal(spawned, true)
  assert.equal((await teardown).confirmed, true)
})

test("win32 containment adopts the child into an owned job and terminates only through the job", async () => {
  const events = []
  const job = new Set()
  const win32 = {
    adopt: (child) => {
      events.push(["adopt", child.pid])
      job.add(child.pid)
    },
    killTree: (pid) => {
      events.push(["killTree", pid])
      job.delete(pid)
    },
    alive: (pid) => job.has(pid),
  }
  const killCalls = []
  const kill = (...args) => {
    killCalls.push(args)
    throw new Error("root-only kill must not be used on win32")
  }
  const containment = createContainment({ platform: "win32", win32, kill, termGraceMs: 20, killTimeoutMs: 200, pollMs: 5 })
  const child = { pid: 8800 }
  await containment.contain(child)
  assert.deepEqual(events, [["adopt", 8800]])
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, true)
  assert.deepEqual(events, [["adopt", 8800], ["killTree", 8800]])
  assert.deepEqual(killCalls, [])
})

test("a root-only kill leaves the tree alive; group teardown reaps it", async (t) => {
  const { pidFile, containment, child } = treeRun(t)
  assert.equal(await waitForFile(pidFile), true)
  const pids = readPids(pidFile)
  await containment.contain(child)
  process.kill(pids.root, "SIGTERM")
  assert.equal(await waitForGone(pids.root), true)
  assert.equal(isAlive(pids.leaf), true)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, true)
  assert.equal(await waitForGone(pids.leaf), true)
})

test("confirmTeardown escalates to SIGKILL when the tree ignores SIGTERM", async (t) => {
  const { pidFile, containment, child } = treeRun(t, { AGY_TREE_IGNORE_TERM: "1", LEAF_IGNORE_TERM: "1" })
  assert.equal(await waitForFile(pidFile), true)
  const pids = readPids(pidFile)
  await containment.contain(child)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, true)
  assert.equal(await waitForGone(pids.root), true)
  assert.equal(await waitForGone(pids.leaf), true)
})
