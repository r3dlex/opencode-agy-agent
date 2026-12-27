import assert from "node:assert/strict"
import test from "node:test"
import { setup } from "../src/index.js"
import { RUNTIME } from "../src/model.js"
import { registration } from "../test-support/plugin-fixtures.js"

function context() {
  // A saved list, so loading does not ask a real agy for one.
  const values = new Map([["models", [{ id: "gemini-4-neon", name: "Gemini 4 Neon" }]]])
  return {
    storage: { get: async (key) => values.get(key), set: async (key, value) => { values.set(key, value) }, remove: async () => {} },
    integration: { transform: async () => (registration()) },
    provider: { transform: async () => (registration()), reload: async () => {} },
    session: { hook: async () => (registration()), get: async () => undefined },
    event: { subscribe: () => ({ async *[Symbol.asyncIterator]() {} }) },
    location: { directory: "/repo" },
  }
}

test("upgrading routes new requests to new code while the old process drains", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  let closed = false
  const old = { owners: 0, agy: { running: true }, close: () => (closed = true) }
  old.unloading = setTimeout(old.close, 30_000)
  globalThis[RUNTIME] = old
  const unload = await setup(context())
  const current = globalThis[RUNTIME]
  await current.listening
  t.after(async () => {
    await unload()
    t.mock.timers.tick(30_000)
    delete globalThis[RUNTIME]
  })
  assert.notEqual(current, old)
  t.mock.timers.tick(30_000)
  assert.equal(closed, false)
  old.agy.running = false
  t.mock.timers.tick(30_000)
  assert.equal(closed, true)
  assert.equal(globalThis[RUNTIME], current)
})

test("a plugin reload in every location keeps agy, and only a lasting unload stops it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const [a, b] = [await setup(context()), await setup(context())]
  const sessions = globalThis[RUNTIME]
  await sessions.listening
  const runtimes = new Set([sessions])
  t.after(() => {
    for (const runtime of runtimes) {
      clearTimeout(runtime.unloading)
      runtime.close()
    }
    delete globalThis[RUNTIME]
  })
  let stops = 0
  sessions.agy.stop = () => stops++

  await a()
  await b()
  const reloadedIndexSpecifier = "../src/index.js?reloaded"
  const { setup: replacementSetup } = await import(reloadedIndexSpecifier)
  const reloaded = await replacementSetup(context())
  runtimes.add(globalThis[RUNTIME])
  await globalThis[RUNTIME].listening
  t.mock.timers.tick(30_000)
  assert.equal(stops, 0)
  assert.equal(globalThis[RUNTIME], sessions)

  await reloaded()
  t.mock.timers.tick(30_000)
  assert.equal(stops, 1)
  assert.equal(globalThis[RUNTIME], undefined)
})
