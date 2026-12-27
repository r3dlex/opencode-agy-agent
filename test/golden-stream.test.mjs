import assert from "node:assert/strict"
import test from "node:test"
import { RUNTIME, createAgyAgent } from "../src/model.js"
import { NO_USAGE, collectStream, driveStep, goldenRig, goldenStep } from "../test-support/golden-fakes.mjs"

test("golden stream: factory freezes specification version, provider and urls", () => {
  const model = createAgyAgent().languageModel("gemini-4-neon")
  assert.equal(model.specificationVersion, "v3")
  assert.equal(model.provider, "agy-agent")
  assert.deepEqual(model.supportedUrls, {})
  assert.equal(model.modelId, "gemini-4-neon")
  assert.equal(model.thought, undefined)
})

test("golden stream: doGenerate refuses and doStream requires a loaded, draining runtime", async (t) => {
  const model = createAgyAgent().languageModel("gemini-4-neon")
  await assert.rejects(model.doGenerate(), /only support streaming/)
  delete globalThis[RUNTIME]
  await assert.rejects(model.doStream({ prompt: [] }), /plugin is not loaded/)
  globalThis[RUNTIME] = { unloading: setTimeout(() => {}, 30000) }
  t.after(() => {
    clearTimeout(globalThis[RUNTIME].unloading)
    delete globalThis[RUNTIME]
  })
  await assert.rejects(model.doStream({ prompt: [] }), /unloading; retry the request/)
})

test("golden stream: doStream frames the run request and passes parts through", async (t) => {
  const captured = {}
  globalThis[RUNTIME] = {
    unloading: undefined,
    run: async (request) => {
      captured.request = request
      request.emit({ type: "text-start", id: "text-1" })
      request.emit({ type: "text-delta", id: "text-1", delta: "hi" })
      request.emit({ type: "text-end", id: "text-1" })
    },
  }
  t.after(() => delete globalThis[RUNTIME])
  const model = createAgyAgent({ thoughtLevel: "high" }).languageModel("gemini-4-neon")
  const prompt = [{ role: "user", content: [{ type: "text", text: "hi" }] }]
  const { stream } = await model.doStream({
    prompt,
    headers: { "x-agy-agent-kind": "primary", "x-agy-agent-session": "ses_stream", "x-agy-agent-directory": "/work" },
    tools: [
      { type: "function", name: "question" },
      { type: "provider-defined", name: "internal" },
    ],
    toolChoice: { type: "auto" },
  })
  assert.deepEqual(await collectStream(stream), [
    { type: "stream-start", warnings: [] },
    { type: "text-start", id: "text-1" },
    { type: "text-delta", id: "text-1", delta: "hi" },
    { type: "text-end", id: "text-1" },
  ])
  assert.equal(captured.request.sessionID, "ses_stream")
  assert.equal(captured.request.directory, "/work")
  assert.equal(captured.request.model, "gemini-4-neon")
  assert.equal(captured.request.thought, "high")
  assert.deepEqual(captured.request.prompt, prompt)
  assert.deepEqual(captured.request.tools, [{ type: "function", name: "question" }])
  assert.equal(captured.request.signal instanceof AbortSignal, true)
})

test("golden stream: side and toolChoice-none requests carry no session and no tools", async (t) => {
  const captured = []
  globalThis[RUNTIME] = {
    unloading: undefined,
    run: async (request) => {
      captured.push(request)
    },
  }
  t.after(() => delete globalThis[RUNTIME])
  const model = createAgyAgent().languageModel("gemini-4-neon")
  const side = await model.doStream({ prompt: [], headers: { "x-agy-agent-kind": "title" }, tools: [{ type: "function", name: "question" }], toolChoice: { type: "auto" } })
  await collectStream(side.stream)
  const none = await model.doStream({
    prompt: [],
    headers: { "x-agy-agent-kind": "primary", "x-agy-agent-session": "ses_stream" },
    tools: [{ type: "function", name: "question" }],
    toolChoice: { type: "none" },
  })
  await collectStream(none.stream)
  assert.equal(captured[0].sessionID, undefined)
  assert.deepEqual(captured[0].tools, [])
  assert.equal(captured[1].sessionID, "ses_stream")
  assert.deepEqual(captured[1].tools, [])
})

test("golden stream: text turn parts and finish usage shape", async (t) => {
  const { sessions } = goldenRig(t, (ctx) => {
    ctx.emit({ sessionUpdate: "usage_update", used: 12345 })
    ctx.say("Hello")
    return { stopReason: "end_turn", usage: { outputTokens: 100, thoughtTokens: 25 } }
  })
  const parts = await driveStep(sessions, goldenStep())
  assert.deepEqual(parts, [
    { type: "text-start", id: "text-1" },
    { type: "text-delta", id: "text-1", delta: "Hello" },
    { type: "text-end", id: "text-1" },
    {
      type: "finish",
      finishReason: { unified: "stop", raw: "end_turn" },
      usage: {
        inputTokens: { total: 12345, noCache: 12345, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 125, text: 100, reasoning: 25 },
        raw: { outputTokens: 100, thoughtTokens: 25 },
      },
    },
  ])
})

test("golden stream: reasoning parts precede text parts", async (t) => {
  const { sessions } = goldenRig(t, (ctx) => {
    ctx.think("planning")
    ctx.say("Hello")
    return { stopReason: "end_turn" }
  })
  const parts = await driveStep(sessions, goldenStep())
  assert.deepEqual(parts, [
    { type: "reasoning-start", id: "reasoning-1" },
    { type: "reasoning-delta", id: "reasoning-1", delta: "planning" },
    { type: "reasoning-end", id: "reasoning-1" },
    { type: "text-start", id: "text-2" },
    { type: "text-delta", id: "text-2", delta: "Hello" },
    { type: "text-end", id: "text-2" },
    { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: NO_USAGE },
  ])
})

test("golden stream: finish reasons map to unified length and content-filter", async (t) => {
  for (const [stopReason, unified] of [
    ["max_tokens", "length"],
    ["refusal", "content-filter"],
  ]) {
    const { sessions } = goldenRig(t, () => ({ stopReason }))
    const parts = await driveStep(sessions, goldenStep({ sessionID: "ses_" + unified }))
    assert.deepEqual(parts.at(-1), { type: "finish", finishReason: { unified, raw: stopReason }, usage: NO_USAGE })
  }
})

test("golden stream: native agy tool calls surface as provider-executed parts", async (t) => {
  const { sessions } = goldenRig(t, (ctx) => {
    ctx.emit({ sessionUpdate: "tool_call", toolCallId: "tc-1", name: "run_command", status: "running", rawInput: { CommandLine: "ls" } })
    ctx.emit({ sessionUpdate: "tool_call", toolCallId: "tc-1", name: "run_command", status: "completed", rawInput: { CommandLine: "ls" }, rawOutput: "file.txt" })
    ctx.say("done")
    return { stopReason: "end_turn" }
  })
  const parts = await driveStep(sessions, goldenStep())
  assert.deepEqual(parts, [
    { type: "tool-call", toolCallId: "tc-1", toolName: "run_command", input: "{\"CommandLine\":\"ls\"}", providerExecuted: true },
    { type: "tool-result", toolCallId: "tc-1", toolName: "run_command", result: "file.txt", isError: false, providerExecuted: true },
    { type: "text-start", id: "text-1" },
    { type: "text-delta", id: "text-1", delta: "done" },
    { type: "text-end", id: "text-1" },
    { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: NO_USAGE },
  ])
})
