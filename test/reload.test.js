import assert from "node:assert/strict"
import test from "node:test"
import { setup } from "../src/index.js"
import { RUNTIME, createAgyAgent } from "../src/model.js"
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

function fakeRuntime(t) {
  const sessions = {
    owners: 0,
    busy: false,
    runs: 0,
    closes: 0,
    run: async () => {
      sessions.runs++
    },
    close: () => {
      sessions.closes++
    },
    remove: async () => {},
    idle: async () => {},
    models: async () => [],
  }
  globalThis[RUNTIME] = sessions
  t.after(() => {
    clearTimeout(sessions.unloading)
    delete globalThis[RUNTIME]
  })
  return sessions
}

test("upgrading routes new requests to new code while the old process drains", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  let closed = false
  const old = { owners: 0, agy: { running: true }, busy: true, close: () => (closed = true) }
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
  old.busy = false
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

test("a provider request during the unload grace window is refused and never runs on the closing runtime", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const sessions = fakeRuntime(t)
  const unload = await setup(context())
  await unload()
  const model = createAgyAgent().languageModel("gemini-4-neon")
  await assert.rejects(model.doStream({ prompt: [] }), /unloading/)
  assert.equal(sessions.runs, 0)
  t.mock.timers.tick(30_000)
  assert.equal(sessions.closes, 1)
  assert.equal(globalThis[RUNTIME], undefined)
})

test("the unload grace close waits for a request already running on the runtime", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const sessions = fakeRuntime(t)
  let settle
  sessions.run = () => {
    sessions.busy = true
    sessions.runs++
    return new Promise((resolve) => {
      settle = () => {
        sessions.busy = false
        resolve()
      }
    })
  }
  const unload = await setup(context())
  const model = createAgyAgent().languageModel("gemini-4-neon")
  await model.doStream({ prompt: [] })
  await unload()
  t.mock.timers.tick(30_000)
  assert.equal(sessions.closes, 0)
  settle()
  t.mock.timers.tick(30_000)
  assert.equal(sessions.closes, 1)
  assert.equal(globalThis[RUNTIME], undefined)
})

test("a re-setup inside the grace window cancels the close and requests run again", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const sessions = fakeRuntime(t)
  const first = await setup(context())
  await first()
  const second = await setup(context())
  t.after(second)
  const model = createAgyAgent().languageModel("gemini-4-neon")
  await model.doStream({ prompt: [] })
  assert.equal(sessions.runs, 1)
  t.mock.timers.tick(30_000)
  assert.equal(sessions.closes, 0)
  assert.equal(globalThis[RUNTIME], sessions)
})

test("a stale unload finalizer cannot close or remove a newer runtime generation", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const sessions = fakeRuntime(t)
  const unload = await setup(context())
  const scheduled = []
  const original = globalThis.setTimeout
  Object.assign(globalThis, {
    setTimeout: (fn, ms) => {
      scheduled.push(fn)
      return original.call(globalThis, fn, ms)
    },
  })
  try {
    await unload()
  } finally {
    globalThis.setTimeout = original
  }
  assert.equal(scheduled.length, 1)
  sessions.agy = { running: true }
  sessions.busy = true
  sessions.version = "0.0.0"
  const replacement = await setup(context())
  const current = globalThis[RUNTIME]
  await current.listening
  let currentClosed = false
  const close = current.close.bind(current)
  current.close = () => {
    currentClosed = true
    close()
  }
  t.after(async () => {
    await replacement()
    clearTimeout(current.unloading)
    current.close()
    delete globalThis[RUNTIME]
  })
  scheduled[0]()
  assert.equal(globalThis[RUNTIME], current)
  assert.equal(currentClosed, false)
  assert.equal(sessions.closes, 0)
  sessions.owners = 0
  sessions.busy = false
  scheduled[0]()
  assert.equal(globalThis[RUNTIME], current)
  assert.equal(currentClosed, false)
  assert.equal(sessions.closes, 1)
  sessions.agy.running = false
  t.mock.timers.tick(30_000)
})
