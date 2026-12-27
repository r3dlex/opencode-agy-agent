import assert from "node:assert/strict"
import test from "node:test"
import { fetchAgyUsage } from "../src/usage.js"
import { fakeContainment, fixture, isAlive, liveMemberKill, readPids, reapTree, spawnFixture, tempPidFile, waitForFile, waitForGone } from "../test-support/containment-helpers.mjs"

process.env.AGY_PATH = fixture("fake-agy-usage.mjs")

test("fetchAgyUsage spawns contained and reads the usage protocol output", async () => {
  let options
  let args
  const result = await fetchAgyUsage({
    containment: fakeContainment(),
    spawn: (_command, argv, opts) => {
      args = argv
      options = opts
      return spawnFixture("fake-agy-usage.mjs", { ...opts, env: { ...process.env } })
    },
  })
  assert.deepEqual(args, ["-p", "/usage", "--output-format", "json"])
  assert.equal(options.detached, true)
  assert.equal(result.ok, true)
  assert.equal(result.configured, true)
})

test("a usage fetch timeout reaps the whole tree, not only the root", async (t) => {
  const { createContainment } = await import("../src/containment.js")
  const pidFile = tempPidFile(t, "agy-usage-")
  t.after(() => reapTree(pidFile))
  const containment = createContainment({ termGraceMs: 50, killTimeoutMs: 2000, pollMs: 10, kill: liveMemberKill })
  const result = await fetchAgyUsage({
    containment,
    timeoutMs: 150,
    spawn: (_command, _argv, opts) => spawnFixture("fake-agy-usage.mjs", { ...opts, env: { ...process.env, USAGE_PID_FILE: pidFile, USAGE_HANG: "1", LEAF_IGNORE_TERM: "1" } }),
  })
  assert.equal(result.ok, false)
  assert.equal(await waitForFile(pidFile), true)
  const pids = readPids(pidFile)
  assert.equal(await waitForGone(pids.root, 3000), true)
  assert.equal(await waitForGone(pids.leaf, 3000), true)
})

test("a new usage fetch waits for the previous tree's confirmed teardown", async (t) => {
  const { createContainment } = await import("../src/containment.js")
  const pidFile = tempPidFile(t, "agy-usage-")
  t.after(() => reapTree(pidFile))
  const containment = createContainment({ termGraceMs: 80, killTimeoutMs: 2000, pollMs: 10, kill: liveMemberKill })
  const first = await fetchAgyUsage({
    containment,
    timeoutMs: 120,
    spawn: (_command, _argv, opts) => spawnFixture("fake-agy-usage.mjs", { ...opts, env: { ...process.env, USAGE_PID_FILE: pidFile, USAGE_HANG: "1", LEAF_IGNORE_TERM: "1" } }),
  })
  assert.equal(first.ok, false)
  assert.equal(await waitForFile(pidFile), true)
  const pids = readPids(pidFile)
  let leafAliveAtSecondSpawn
  const second = await fetchAgyUsage({
    containment,
    spawn: (_command, _argv, opts) => {
      leafAliveAtSecondSpawn = isAlive(pids.leaf)
      return spawnFixture("fake-agy-usage.mjs", { ...opts, env: { ...process.env } })
    },
  })
  assert.equal(leafAliveAtSecondSpawn, false)
  assert.equal(second.ok, true)
})
