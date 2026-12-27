import { spawn } from "node:child_process"
import { EventEmitter } from "node:events"
import { PassThrough } from "node:stream"
import { fileURLToPath } from "node:url"
import { RUNTIME } from "../src/model.js"
import { Sessions } from "../src/sessions.js"
import { user } from "./message-fixtures.js"
import { memoryStorage } from "./storage-fixtures.js"

export const NO_USAGE = {
  inputTokens: { total: undefined, noCache: undefined, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 0, text: 0, reasoning: 0 },
  raw: undefined,
}

export const okTurn = (ctx) => {
  ctx.say("ok")
  return { stopReason: "end_turn" }
}

export class FakeRuntime {
  owners = 0
  busy = false
  unloading = undefined
  constructor(models) {
    this.models = models
  }
  close() {}
  async remove() {}
  async idle() {}
}

export function installRuntime(t, models = async () => []) {
  const runtime = new FakeRuntime(models)
  globalThis[RUNTIME] = runtime
  t.after(() => {
    clearTimeout(runtime.unloading)
    delete globalThis[RUNTIME]
  })
  return runtime
}

export function hostContext(saved) {
  const recorded = { integrations: [], methods: [], providers: [], hooks: [], subscriptions: [], rpc: [], reloads: 0 }
  const values = new Map(saved === undefined ? [] : [["models", saved]])
  const ctx = {
    storage: {
      get: async (key) => values.get(key),
      set: async (key, value) => {
        values.set(key, value)
      },
      remove: async (key) => {
        values.delete(key)
      },
    },
    integration: {
      transform: async (edit) => {
        edit({
          update: (id, change) => {
            const entry = {}
            change(entry)
            recorded.integrations.push({ id, entry })
          },
          method: {
            update: (method) => recorded.methods.push(method),
          },
        })
        return { dispose: async () => {} }
      },
    },
    provider: {
      transform: async (edit) => {
        edit({ add: (provider) => recorded.providers.push(provider) })
        return { dispose: async () => {} }
      },
      reload: async () => {
        recorded.reloads += 1
      },
    },
    session: {
      hook: async (name, handler, scope) => {
        recorded.hooks.push({ name, handler, scope })
        return { dispose: async () => {} }
      },
      get: async () => undefined,
    },
    event: {
      subscribe: (subscription) => {
        recorded.subscriptions.push(subscription)
        return (async function* () {})()
      },
    },
    rpc: {
      register: async (definition, methods) => {
        recorded.rpc.push({ definition, methods })
      },
    },
    location: { directory: "/repo" },
  }
  return { ctx, recorded, values }
}

export async function postRaw(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body,
  })
  return { status: response.status, body: await response.text() }
}

export function postJson(url, message) {
  return postRaw(url, JSON.stringify(message))
}

export function scriptedAgy(handler) {
  const bridges = new Map()
  let created = 0
  let prompts = 0
  const agy = {
    listeners: new Map(),
    requests: [],
    stops: [],
    account: undefined,
    age: 0,
    outdated: false,
    async start() {
      return { authMethods: [{ id: "oauth-personal" }] }
    },
    stop(reason) {
      agy.stops.push(reason)
    },
    notify(method, params) {
      agy.requests.push({ kind: "notify", method, params })
    },
    async request(method, params) {
      agy.requests.push({ kind: "request", method, params })
      if (method === "session/new" || method === "session/resume") {
        const url = params.mcpServers?.[0]?.env?.find((entry) => entry.name === "AGY_BRIDGE_URL")?.value
        const sessionId = method === "session/new" ? "agy-golden-" + ++created : params.sessionId
        if (url) bridges.set(sessionId, url)
        return method === "session/new" ? { sessionId, configOptions: [] } : {}
      }
      if (method === "session/prompt") {
        const index = ++prompts
        return handler(
          {
            sessionId: params.sessionId,
            blocks: params.prompt,
            index,
            say: (text) => agy.listeners.get(params.sessionId)?.update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } }),
            think: (text) => agy.listeners.get(params.sessionId)?.update({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text } }),
            emit: (update) => agy.listeners.get(params.sessionId)?.update(update),
            call: (id, name, args) => postJson(bridges.get(params.sessionId), { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
          },
          index,
        )
      }
      return {}
    },
  }
  return agy
}

export function goldenRig(t, handler, storage = memoryStorage()) {
  const agy = scriptedAgy(handler)
  const sessions = new Sessions(storage, () => agy)
  t.after(() => sessions.close())
  return { agy, sessions, storage }
}

export function goldenStep(overrides = {}) {
  return { sessionID: "ses_golden", directory: "/repo", model: "gemini-4-neon", prompt: [user("hi")], tools: [], ...overrides }
}

export function spawnBridge(t, url) {
  const bridge = fileURLToPath(new URL("../src/bridge.js", import.meta.url))
  const child = spawn(process.execPath, [bridge], { env: { ...process.env, AGY_BRIDGE_URL: url }, stdio: ["pipe", "pipe", "inherit"] })
  t.after(() => child.kill())
  const lines = []
  child.stdout.setEncoding("utf8")
  child.stdout.on("data", (chunk) => lines.push(...chunk.split("\n").filter(Boolean)))
  return { child, lines }
}

export function fakeChild(pid = 4242) {
  const child = new EventEmitter()
  child.pid = pid
  child.stdin = new PassThrough()
  child.stdout = new PassThrough()
  child.stderr = new PassThrough()
  child.writes = []
  child.stdin.on("data", (chunk) => child.writes.push(chunk.toString()))
  child.kill = () => true
  return child
}

export function useAgyPath(t, value) {
  const previous = process.env.AGY_PATH
  process.env.AGY_PATH = value
  t.after(() => {
    if (previous === undefined) delete process.env.AGY_PATH
    else process.env.AGY_PATH = previous
  })
}

export async function driveStep(sessions, request) {
  const parts = []
  await sessions.run({ ...request, emit: (part) => parts.push(part) })
  return parts
}

export async function collectStream(stream) {
  const parts = []
  const reader = stream.getReader()
  while (true) {
    const { done, value } = await reader.read()
    if (done) return parts
    parts.push(value)
  }
}
