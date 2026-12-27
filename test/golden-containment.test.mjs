import assert from "node:assert/strict"
import test from "node:test"
import { spawnContained } from "../src/acp.js"
import { ContainmentError, TeardownError, createContainment } from "../src/containment.js"
import { fakeContainment } from "../test-support/containment-helpers.mjs"

test("golden containment: error identities and per-platform spawn options", () => {
  assert.equal(new ContainmentError("x").name, "ContainmentError")
  assert.equal(new TeardownError("y").name, "TeardownError")
  assert.equal(new ContainmentError("x") instanceof Error, true)
  assert.equal(new TeardownError("y") instanceof Error, true)
  for (const platform of ["darwin", "linux"]) {
    const options = createContainment({ platform }).spawnOptions()
    assert.equal(options.detached, true)
    assert.deepEqual(Object.keys(options), ["detached"])
  }
  assert.throws(
    () => createContainment({ platform: "freebsd" }).spawnOptions(),
    (error) => error instanceof ContainmentError && error.message === "unsupported platform for containment: freebsd",
  )
  assert.throws(
    () => createContainment({ platform: "win32" }).spawnOptions(),
    (error) => error instanceof ContainmentError && error.message === "win32 containment requires an injected job ownership handler",
  )
  const job = { adopt() {}, killTree() {}, alive: () => false }
  const windows = createContainment({ platform: "win32", win32: job }).spawnOptions()
  assert.equal(windows.windowsHide, true)
  assert.deepEqual(Object.keys(windows), ["windowsHide"])
})

test("golden containment: group verification and the exact refusal message", async () => {
  const probes = []
  const kill = (pid, signal) => {
    probes.push([pid, signal])
    if (pid === -7300 && signal === 0) return
    throw Object.assign(new Error("operation not permitted"), { code: "EPERM" })
  }
  const containment = createContainment({ platform: "linux", kill })
  await containment.contain({ pid: 7300 })
  assert.deepEqual(probes, [[-7300, 0]])
  const refusing = createContainment({
    platform: "linux",
    kill: () => {
      throw Object.assign(new Error("operation not permitted"), { code: "EPERM" })
    },
  })
  await assert.rejects(
    refusing.contain({ pid: 7301 }),
    (error) => error instanceof ContainmentError && error.message === "process group 7301 could not be verified: operation not permitted",
  )
})

test("golden containment: teardown escalation and the exact survival message", async () => {
  const signals = []
  const kill = (pid, signal) => {
    if (pid !== -7400) throw Object.assign(new Error("no such process"), { code: "ESRCH" })
    if (signal === 0) return
    signals.push(signal)
  }
  const containment = createContainment({ platform: "linux", kill, termGraceMs: 20, killTimeoutMs: 80, pollMs: 5 })
  const child = { pid: 7400 }
  await containment.contain(child)
  const result = await containment.confirmTeardown(child)
  assert.equal(result.confirmed, false)
  assert.deepEqual(signals, ["SIGTERM", "SIGKILL"])
  assert.equal(result.error instanceof TeardownError, true)
  assert.equal(result.error.message, "process tree 7400 survived SIGKILL for 80 ms")
  await assert.rejects(
    containment.waitForTeardowns(),
    (error) => error instanceof TeardownError && error.message === "process tree 7400 survived SIGKILL for 80 ms",
  )
})

test("golden containment: spawnContained ordering and abandonment", async () => {
  const events = []
  const containment = fakeContainment({
    waitForTeardowns: async () => {
      events.push("wait")
    },
    spawnOptions: () => {
      events.push("options")
      return { detached: true }
    },
    contain: async () => {
      events.push("contain")
    },
  })
  const child = { pid: 7500 }
  const spawn = (command, args, options) => {
    events.push("spawn")
    assert.equal(command, "/sentinel/agy")
    assert.deepEqual(args, ["acp", "--app-data-dir", "opencode-agent"])
    assert.deepEqual(options, { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: true })
    return child
  }
  const returned = await spawnContained(spawn, containment, "/sentinel/agy", ["acp", "--app-data-dir", "opencode-agent"], ["pipe", "pipe", "pipe"])
  assert.equal(returned, child)
  assert.deepEqual(events, ["wait", "options", "spawn", "contain"])
  const broken = fakeContainment({
    contain: async () => {
      throw new ContainmentError("process group could not be verified")
    },
    confirmTeardown: async () => {
      events.push("confirm")
      return { confirmed: false }
    },
    abandon: () => {
      events.push("abandon")
    },
  })
  const spawnAgain = () => {
    events.push("spawn")
    return child
  }
  await assert.rejects(spawnContained(spawnAgain, broken, "/sentinel/agy", [], ["pipe", "pipe", "pipe"]), /could not be verified/)
  assert.deepEqual(events.slice(4), ["spawn", "confirm", "abandon"])
})

test("golden containment: abandon targets group and root", async () => {
  const targets = []
  const kill = (pid, signal) => {
    if (signal === 0) return
    targets.push([pid, signal])
    throw new Error("already dead")
  }
  const containment = createContainment({ platform: "linux", kill })
  const child = { pid: 7600 }
  await containment.contain(child)
  containment.abandon(child)
  assert.deepEqual(targets, [
    [-7600, "SIGKILL"],
    [7600, "SIGKILL"],
  ])
})
