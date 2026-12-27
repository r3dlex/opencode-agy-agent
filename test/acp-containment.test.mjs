import assert from "node:assert/strict"
import { EventEmitter } from "node:events"
import test from "node:test"
import { Agy } from "../src/acp.js"
import { fakeContainment, fixture, isAlive, liveMemberKill, readPids, reapTree, spawnFixture, tempPidFile, waitFor, waitForFile, waitForGone } from "../test-support/containment-helpers.mjs"

process.env.AGY_PATH = fixture("fake-agy-tree.mjs")

class FakeChild extends EventEmitter {
  pid = 4242
  writes = []
  stdin = {
    write: (chunk) => {
      this.events.push("write")
      this.writes.push(chunk)
      return true
    },
  }
  stdout = Object.assign(new EventEmitter(), { setEncoding: () => {} })
  stderr = { resume: () => {} }
  kill() {}
  constructor(events = []) {
    super()
    this.events = events
  }
}

const treeEnv = (t) => {
  const pidFile = tempPidFile(t, "agy-acp-")
  process.env.AGY_TREE_PID_FILE = pidFile
  t.after(() => reapTree(pidFile))
  return pidFile
}

const answerInitialize = (child) => {
  const request = JSON.parse(child.writes[0])
  const line = JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { protocolVersion: 1, authMethods: [] } })
  child.stdout.emit("data", line + String.fromCharCode(10))
  return request
}

test("start establishes containment before the first ACP byte", async (t) => {
  treeEnv(t)
  const events = []
  const child = new FakeChild(events)
  const containment = fakeContainment({
    spawnOptions: () => {
      events.push("spawnOptions")
      return { detached: true }
    },
    waitForTeardowns: async () => {
      events.push("waitForTeardowns")
    },
    contain: async (c) => {
      events.push("contain")
      assert.equal(c, child)
    },
  })
  let options
  const agy = new Agy({
    containment,
    spawn: (_command, _args, opts) => {
      events.push("spawn")
      options = opts
      return child
    },
  })
  t.after(() => agy.stop())
  const ready = agy.start()
  assert.equal(await waitFor(() => child.writes.length > 0, 1000), true)
  const request = answerInitialize(child)
  assert.equal(request.method, "initialize")
  await ready
  assert.deepEqual(events, ["waitForTeardowns", "spawnOptions", "spawn", "contain", "write"])
  assert.equal(options.detached, true)
  assert.deepEqual(options.stdio, ["pipe", "pipe", "pipe"])
})

test("a spawn failure refuses the start and never falls back to an uncontained child", async (t) => {
  treeEnv(t)
  let calls = 0
  const agy = new Agy({
    containment: fakeContainment(),
    spawn: () => {
      calls++
      throw new Error("detached is not supported")
    },
  })
  t.after(() => agy.stop())
  await assert.rejects(agy.start(), /detached is not supported/)
  assert.equal(calls, 1)
  assert.equal(agy.running, false)
})

test("a platform without containment refuses before any spawn", async (t) => {
  treeEnv(t)
  let calls = 0
  const containment = fakeContainment({
    spawnOptions: () => {
      throw new Error("unsupported platform for containment: freebsd")
    },
  })
  const agy = new Agy({
    containment,
    spawn: () => {
      calls++
      return new FakeChild()
    },
  })
  t.after(() => agy.stop())
  await assert.rejects(agy.start(), /unsupported platform for containment/)
  assert.equal(calls, 0)
})

test("a containment verification failure refuses the start, writes no byte and abandons the child", async (t) => {
  treeEnv(t)
  const child = new FakeChild()
  let abandoned = 0
  let calls = 0
  const containment = fakeContainment({
    contain: async () => {
      throw new Error("process group could not be verified")
    },
    abandon: () => {
      abandoned++
    },
  })
  const agy = new Agy({
    containment,
    spawn: () => {
      calls++
      return child
    },
  })
  t.after(() => agy.stop())
  await assert.rejects(agy.start(), /could not be verified/)
  assert.equal(calls, 1)
  assert.equal(abandoned, 1)
  assert.equal(child.writes.length, 0)
})

test("a replacement start waits for the previous tree's confirmed teardown", async (t) => {
  treeEnv(t)
  const events = []
  let release
  const teardownDone = new Promise((resolve) => {
    release = resolve
  })
  let pendingTeardown
  let memo
  const containment = fakeContainment({
    waitForTeardowns: async () => {
      events.push("wait")
      if (pendingTeardown) {
        await pendingTeardown
        events.push("waited")
      }
    },
    confirmTeardown: () => {
      if (!memo) {
        events.push("confirm")
        pendingTeardown = teardownDone
        memo = Promise.resolve({ confirmed: true })
      }
      return memo
    },
  })
  const children = []
  const agy = new Agy({
    containment,
    spawn: () => {
      events.push("spawn")
      const child = new FakeChild(events)
      children.push(child)
      return child
    },
  })
  t.after(() => agy.stop())
  const first = agy.start()
  assert.equal(await waitFor(() => children.length === 1 && children[0].writes.length > 0, 1000), true)
  answerInitialize(children[0])
  await first
  void agy.stop()
  const second = agy.start()
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(children.length, 1)
  release()
  assert.equal(await waitFor(() => children.length === 2 && children[1].writes.length > 0, 1000), true)
  answerInitialize(children[1])
  await second
  assert.equal(children.length, 2)
  assert.ok(events.indexOf("confirm") < events.lastIndexOf("spawn"))
})

test("stop reaps the whole process group, not only the root", async (t) => {
  const { createContainment } = await import("../src/containment.js")
  const pidFile = treeEnv(t)
  const containment = createContainment({ termGraceMs: 100, killTimeoutMs: 3000, pollMs: 10, kill: liveMemberKill })
  const agy = new Agy({
    containment,
    spawn: (_command, _args, options) => spawnFixture("fake-agy-tree.mjs", { ...options, env: { ...process.env, AGY_TREE_PID_FILE: pidFile } }),
  })
  t.after(() => agy.stop())
  await agy.start()
  assert.equal(await waitForFile(pidFile), true)
  const pids = readPids(pidFile)
  await agy.stop()
  assert.equal(await waitForGone(pids.root), true)
  assert.equal(await waitForGone(pids.leaf), true)
})

test("a fresh runtime cannot start beside another runtime's unconfirmed teardown", async (t) => {
  const { createContainment } = await import("../src/containment.js")
  const pidFileA = treeEnv(t)
  const pidFileB = tempPidFile(t, "agy-acp-b-")
  t.after(() => reapTree(pidFileB))
  const containment = createContainment({ termGraceMs: 100, killTimeoutMs: 3000, pollMs: 10, kill: liveMemberKill })
  const first = new Agy({
    containment,
    spawn: (_command, _args, options) => spawnFixture("fake-agy-tree.mjs", { ...options, env: { ...process.env, AGY_TREE_PID_FILE: pidFileA, LEAF_TERM_DELAY_MS: "400" } }),
  })
  t.after(() => first.stop())
  await first.start()
  assert.equal(await waitForFile(pidFileA), true)
  const firstPids = readPids(pidFileA)
  let leafAliveAtSecondSpawn
  const second = new Agy({
    containment,
    spawn: (_command, _args, options) => {
      leafAliveAtSecondSpawn = isAlive(firstPids.leaf)
      return spawnFixture("fake-agy-tree.mjs", { ...options, env: { ...process.env, AGY_TREE_PID_FILE: pidFileB } })
    },
  })
  t.after(() => second.stop())
  void first.stop()
  await second.start()
  assert.equal(leafAliveAtSecondSpawn, false)
  assert.equal(await waitForFile(pidFileB), true)
})
