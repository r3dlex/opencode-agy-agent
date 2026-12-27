import assert from "node:assert/strict"
import test from "node:test"
import plugin, { setup } from "../src/index.js"
import { PROVIDER_ID, createAgyAgent } from "../src/model.js"
import { hostContext, installRuntime } from "../test-support/golden-fakes.mjs"

test("golden registration: plugin identity, display name, login method and provider info", async (t) => {
  installRuntime(t, async () => {
    throw new Error("a saved catalog needs no model read")
  })
  const { ctx, recorded } = hostContext([
    { id: "gemini-4-neon", name: "Gemini 4 Neon" },
    { id: "claude-opus-5-5", name: "Claude Opus 5.5" },
  ])
  t.after(await setup(ctx))
  assert.equal(plugin.id, "opencode-agy-agent")
  assert.equal(plugin.setup, setup)
  assert.equal(PROVIDER_ID, "agy-agent")
  assert.deepEqual(recorded.integrations, [{ id: "agy-agent", entry: { name: "Antigravity Rust" } }])
  assert.equal(recorded.methods.length, 1)
  assert.equal(recorded.methods[0].integrationID, "agy-agent")
  assert.equal(recorded.methods[0].method.id, "agy-login")
  assert.equal(recorded.methods[0].method.type, "command")
  assert.equal(recorded.methods[0].method.label, "Sign in with Google (agy)")
  assert.equal(recorded.methods[0].method.command[0], process.execPath)
  assert.match(recorded.methods[0].method.command[1], /src\/login\.js$/)
  assert.equal(recorded.providers.length, 1)
  assert.equal(recorded.providers[0].info.id, "agy-agent")
  assert.equal(recorded.providers[0].info.name, "Antigravity Rust")
  assert.equal(recorded.providers[0].info.activation, "auto")
  assert.match(recorded.providers[0].info.package, /^aisdk:file:\/\/.+\/src\/model\.js$/)
  assert.deepEqual(
    recorded.providers[0].models.map((model) => model.id),
    ["gemini-4-neon"],
  )
})

test("golden registration: model.request headers, retry refusal and event types", async (t) => {
  installRuntime(t)
  const { ctx, recorded } = hostContext([{ id: "gemini-4-neon", name: "Gemini 4 Neon" }])
  t.after(await setup(ctx))
  assert.deepEqual(
    recorded.hooks.map((hook) => hook.name),
    ["model.request", "retry"],
  )
  for (const hook of recorded.hooks) assert.deepEqual(hook.scope, { providerID: "agy-agent" })
  const onRequest = recorded.hooks[0].handler
  const primary = { kind: "primary", sessionID: "ses_hook", headers: {} }
  ctx.session.get = async () => ({ data: { location: { directory: "/work" } } })
  await onRequest(primary)
  assert.deepEqual(primary.headers, {
    "x-agy-agent-kind": "primary",
    "x-agy-agent-session": "ses_hook",
    "x-agy-agent-directory": "/work",
  })
  const fallback = { kind: "title", sessionID: "ses_hook", headers: {} }
  ctx.session.get = async () => {
    throw new Error("missing session")
  }
  await onRequest(fallback)
  assert.deepEqual(fallback.headers, {
    "x-agy-agent-kind": "title",
    "x-agy-agent-session": "ses_hook",
    "x-agy-agent-directory": "/repo",
  })
  const retry = {}
  recorded.hooks[1].handler(retry)
  assert.deepEqual(retry.decision, { retry: false })
  assert.deepEqual(recorded.subscriptions, [
    {
      types: [
        "session.execution.succeeded",
        "session.execution.failed",
        "session.execution.interrupted",
        "session.deleted",
        "credential.updated",
        "credential.switched",
      ],
    },
  ])
})

test("golden registration: usage RPC registers under the provider-scoped id", async (t) => {
  installRuntime(t)
  const { ctx, recorded } = hostContext([{ id: "gemini-4-neon", name: "Gemini 4 Neon" }])
  t.after(await setup(ctx))
  assert.equal(recorded.rpc.length, 1)
  assert.equal(recorded.rpc[0].definition.id, "provider-usage.agy-agent")
  assert.equal(typeof recorded.rpc[0].methods.read, "function")
})

test("golden settings: offered model info freezes limit, capabilities, variants and cost", async (t) => {
  installRuntime(t)
  const { ctx, recorded } = hostContext([{ id: "gemini-4-neon", name: "Gemini 4 Neon" }])
  t.after(await setup(ctx))
  assert.deepEqual(recorded.providers[0].models, [
    {
      id: "gemini-4-neon",
      modelID: "gemini-4-neon",
      providerID: "agy-agent",
      name: "Gemini 4 Neon",
      capabilities: { tools: true, input: ["text", "image"], output: ["text"] },
      variants: [
        { id: "low", settings: { thoughtLevel: "low" } },
        { id: "medium", settings: { thoughtLevel: "medium" } },
        { id: "high", settings: { thoughtLevel: "high" } },
        { id: "xhigh", settings: { thoughtLevel: "xhigh" } },
      ],
      time: { released: 0 },
      cost: [],
      status: "active",
      enabled: true,
      limit: { context: 1048576, output: 0 },
    },
  ])
})

test("golden settings: thought levels and Gemini-only model ids", () => {
  const provider = createAgyAgent({ thoughtLevel: "xhigh" })
  assert.equal(provider.languageModel("gemini-4-neon").thought, "xhigh")
  assert.throws(() => createAgyAgent({ thoughtLevel: "max" }).languageModel("gemini-4-neon"), /thought level must be one of low, medium, high, xhigh/)
  assert.throws(() => createAgyAgent().languageModel("claude-opus-5-5"), /only runs Gemini models, not claude-opus-5-5/)
})

test("golden storage: catalog row keeps Gemini id and name pairs", async (t) => {
  const runtime = installRuntime(t)
  const { ctx, recorded, values } = hostContext([])
  t.after(await setup(ctx))
  await runtime.onModels([
    {
      id: "model",
      options: [
        { value: "gemini-4-neon", name: "Gemini 4 Neon" },
        { value: "claude-opus-5-5", name: "Claude Opus 5.5" },
      ],
    },
  ])
  assert.deepEqual(values.get("models"), [{ id: "gemini-4-neon", name: "Gemini 4 Neon" }])
  assert.equal(recorded.reloads, 1)
})
