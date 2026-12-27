import assert from "node:assert/strict"
import test from "node:test"
import { Sessions } from "../src/sessions.js"
import { user } from "../test-support/message-fixtures.js"
import { memoryStorage } from "../test-support/storage-fixtures.js"

const started = Date.now()

function deferred() {
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  return { promise, resolve, reject }
}

const counters = {
  sessionIds: new Set(),
  prompts: 0,
  cancels: 0,
  switches: 0,
  inFlightPerSession: new Map(),
  globalInFlight: 0,
  maxInFlightPerSession: 0,
  maxInFlightGlobal: 0,
}

function trackInflight(agyID, delta) {
  const next = Math.max(0, (counters.inFlightPerSession.get(agyID) ?? 0) + delta)
  counters.inFlightPerSession.set(agyID, next)
  counters.globalInFlight = Math.max(0, counters.globalInFlight + delta)
  counters.maxInFlightPerSession = Math.max(counters.maxInFlightPerSession, next)
  counters.maxInFlightGlobal = Math.max(counters.maxInFlightGlobal, counters.globalInFlight)
}

class FakeACP {
  listeners = new Map()
  prompts = []
  cancels = []
  resumes = []
  closed = []
  #next = 0
  #turns = new Map()
  #promptWaiters = []
  #cancelWaiters = []

  async start() {}
  stop() {}
  get age() { return 0 }
  get outdated() { return false }

  async request(method, params) {
    if (method === "session/new") {
      return { sessionId: `agy-${++this.#next}`, configOptions: [] }
    }
    if (method === "session/resume") {
      this.resumes.push(params.sessionId)
      return {}
    }
    if (method === "session/close") {
      this.closed.push(params.sessionId)
      return {}
    }
    if (method === "session/set_config_option") return {}
    if (method === "session/prompt") {
      const d = deferred()
      this.prompts.push({ sessionId: params.sessionId, text: params.prompt.map((b) => b.text ?? "").join("\n") })
      this.#turns.set(params.sessionId, d)
      counters.prompts++
      counters.sessionIds.add(params.sessionId)
      trackInflight(params.sessionId, 1)
      this.#notifyPromptWaiters()
      return d.promise
    }
    return {}
  }

  notify(method, params) {
    if (method === "session/cancel") {
      this.cancels.push(params.sessionId)
      counters.cancels++
      const turn = this.#turns.get(params.sessionId)
      if (turn) {
        this.#turns.delete(params.sessionId)
        trackInflight(params.sessionId, -1)
        turn.resolve({ stopReason: "cancelled" })
      }
      this.#notifyCancelWaiters()
    }
  }

  resolvePrompt(agyID, result = { stopReason: "end_turn" }, updates = []) {
    const turn = this.#turns.get(agyID)
    assert.ok(turn, `no pending prompt for ${agyID}`)
    this.#turns.delete(agyID)
    trackInflight(agyID, -1)
    for (const update of updates) this.listeners.get(agyID)?.update(update)
    turn.resolve(result)
  }

  pending(agyID) {
    return this.#turns.has(agyID)
  }

  waitForPrompts(count) {
    if (this.prompts.length >= count) return Promise.resolve()
    return new Promise((resolve) => this.#promptWaiters.push({ count, resolve }))
  }

  #notifyPromptWaiters() {
    const ready = this.#promptWaiters.filter((w) => this.prompts.length >= w.count)
    this.#promptWaiters = this.#promptWaiters.filter((w) => this.prompts.length < w.count)
    for (const w of ready) w.resolve()
  }

  #notifyCancelWaiters() {
    const ready = this.#cancelWaiters.filter((w) => this.cancels.length >= w.count)
    this.#cancelWaiters = this.#cancelWaiters.filter((w) => this.cancels.length < w.count)
    for (const w of ready) w.resolve()
  }
}

function harness(t) {
  const agy = new FakeACP()
  const sessions = new Sessions(memoryStorage(), () => agy)
  t.after(() => sessions.close())
  return { agy, sessions }
}

function makeRequest(sessionID, text, emit, signal) {
  return {
    sessionID,
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [user(text)],
    tools: [],
    emit,
    signal,
  }
}

let lastSwitch = null
function trackSwitch(sessionID) {
  if (lastSwitch !== null && lastSwitch !== sessionID) counters.switches++
  lastSwitch = sessionID
}

function textOf(parts) {
  return parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
}

function agyIDFor(agy, text) {
  const prompt = agy.prompts.find((p) => p.text.includes(text))
  assert.ok(prompt, `no prompt containing "${text}"`)
  return prompt.sessionId
}

test("three concurrent sessions progress independently with per-session ordering", { timeout: 10_000 }, async (t) => {
  const { agy, sessions } = harness(t)

  const events = { A: [], B: [], C: [] }
  const emitFor = (id) => (part) => events[id].push(part)

  trackSwitch("A")
  const runA = sessions.run(makeRequest("A", "hello A", emitFor("A")))
  trackSwitch("B")
  const runB = sessions.run(makeRequest("B", "hello B", emitFor("B")))
  trackSwitch("C")
  const runC = sessions.run(makeRequest("C", "hello C", emitFor("C")))

  await agy.waitForPrompts(3)
  assert.equal(agy.prompts.length, 3)

  const idA = agyIDFor(agy, "hello A")
  const idB = agyIDFor(agy, "hello B")
  const idC = agyIDFor(agy, "hello C")
  assert.equal(new Set([idA, idB, idC]).size, 3, "distinct agy session IDs")

  // Resolve C first: independent sessions make progress in parallel.
  agy.resolvePrompt(idC, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply C" } },
  ])
  await runC
  assert.ok(agy.pending(idA), "A still in flight after C completed")
  assert.ok(agy.pending(idB), "B still in flight after C completed")

  agy.resolvePrompt(idA, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply A" } },
  ])
  await runA
  assert.ok(agy.pending(idB), "B still in flight after A completed")

  agy.resolvePrompt(idB, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply B" } },
  ])
  await runB

  // Per-session ordering: each session received only its own events.
  assert.equal(textOf(events.A), "reply A")
  assert.equal(textOf(events.B), "reply B")
  assert.equal(textOf(events.C), "reply C")
  assert.equal(events.A.at(-1)?.type, "finish")
  assert.equal(events.B.at(-1)?.type, "finish")
  assert.equal(events.C.at(-1)?.type, "finish")
})

test("cancellation targets only the intended session when switching", { timeout: 10_000 }, async (t) => {
  const { agy, sessions } = harness(t)

  const events = { A: [], B: [] }

  trackSwitch("A")
  const runA = sessions.run(makeRequest("A", "work A", (p) => events.A.push(p)))
  await agy.waitForPrompts(1)
  const idA = agyIDFor(agy, "work A")

  trackSwitch("B")
  const runB = sessions.run(makeRequest("B", "work B", (p) => events.B.push(p)))
  await agy.waitForPrompts(2)
  const idB = agyIDFor(agy, "work B")
  assert.notEqual(idA, idB)

  // Cancel A while B is in flight.
  trackSwitch("A")
  await sessions.idle("A")
  await runA

  assert.deepEqual(agy.cancels, [idA], "cancel targeted only A's agy session")
  assert.ok(agy.pending(idB), "B's prompt is still pending")

  // B completes normally.
  agy.resolvePrompt(idB, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply B" } },
  ])
  await runB

  // No events crossed sessions.
  assert.equal(textOf(events.A), "", "A received no text events")
  assert.equal(textOf(events.B), "reply B", "B received only its own events")
  assert.ok(!agy.cancels.includes(idB), "B was never cancelled")
  assert.ok(!agy.closed.includes(idB), "B was never closed")
})

test("switching A -> B -> A keeps cancel/close/resume attached to the correct session", { timeout: 10_000 }, async (t) => {
  const { agy, sessions } = harness(t)

  const events = { A: [], B: [] }

  // A starts an outstanding operation.
  trackSwitch("A")
  const runA1 = sessions.run(makeRequest("A", "first A", (p) => events.A.push(p)))
  await agy.waitForPrompts(1)
  const idA = agyIDFor(agy, "first A")

  // Switch to B, complete B's operation.
  trackSwitch("B")
  const runB = sessions.run(makeRequest("B", "work B", (p) => events.B.push(p)))
  await agy.waitForPrompts(2)
  const idB = agyIDFor(agy, "work B")
  agy.resolvePrompt(idB, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply B" } },
  ])
  await runB

  // Switch back to A: cancel the outstanding operation.
  trackSwitch("A")
  await sessions.idle("A")
  await runA1

  // Cancel targeted A's agy session, not B's.
  assert.deepEqual(agy.cancels, [idA])
  assert.ok(!agy.cancels.includes(idB), "B was never cancelled")
  assert.ok(!agy.closed.includes(idB), "B was never closed")
  assert.ok(!agy.resumes.includes(idB), "B was never resumed")

  // Event delivery remained attached to the correct session.
  assert.equal(textOf(events.B), "reply B")
  assert.equal(textOf(events.A), "", "A received no text events before cancel")

  // Re-run A: it must not touch B's agy session.
  trackSwitch("A")
  const runA2 = sessions.run(makeRequest("A", "second A", (p) => events.A.push(p)))
  await agy.waitForPrompts(3)
  const idA2 = agyIDFor(agy, "second A")

  // A's second prompt must not reuse B's agy session.
  assert.notEqual(idA2, idB, "A's re-run did not acquire B's agy session")
  assert.ok(!agy.cancels.includes(idB), "B still not cancelled")
  assert.ok(!agy.closed.includes(idB), "B still not closed")

  agy.resolvePrompt(idA2, { stopReason: "end_turn" }, [
    { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "reply A2" } },
  ])
  await runA2

  assert.equal(textOf(events.A), "reply A2")
  assert.equal(textOf(events.B), "reply B", "B's events unchanged")
})

test("telemetry", (t) => {
  t.diagnostic(JSON.stringify({
    sessions: counters.sessionIds.size,
    prompts: counters.prompts,
    cancels: counters.cancels,
    switches: counters.switches,
    maxInFlightPerSession: counters.maxInFlightPerSession,
    maxInFlightGlobal: counters.maxInFlightGlobal,
    elapsedMs: Date.now() - started,
  }))
})
