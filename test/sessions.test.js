import assert from "node:assert/strict"
import http from "node:http"
import test from "node:test"
import { Sessions, serverName, toolName, toolPrefix } from "../src/sessions.js"
import { toolResult, user } from "../test-support/message-fixtures.js"
import { memoryStorage } from "../test-support/storage-fixtures.js"
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function postJson(url, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method: "POST", headers: { "content-type": "application/json" } }, (res) => {
      let data = ""
      res.setEncoding("utf8")
      res.on("data", (chunk) => (data += chunk))
      res.on("end", () => resolve({ status: res.statusCode, body: data }))
    })
    req.on("error", reject)
    req.end(JSON.stringify(body))
  })
}

// Fake Agy driving the plugin's real local MCP HTTP endpoint for tool calls.
class FakeToolAgy {
  listeners = new Map()
  prompts = []
  resumes = []
  cancels = []
  closed = []
  account = undefined
  #next = 0
  #bridgeUrl = new Map()
  #turns = new Map()
  handler

  async start() {}
  stop() {}
  get age() {
    return 0
  }
  get outdated() {
    return false
  }
  async request(method, params) {
    if (method === "session/new") {
      const sessionId = `agy-${++this.#next}`
      const url = params.mcpServers?.[0]?.env?.find((item) => item.name === "AGY_BRIDGE_URL")?.value
      if (url) this.#bridgeUrl.set(sessionId, url)
      return { sessionId, configOptions: [] }
    }
    if (method === "session/resume") {
      this.resumes.push(params.sessionId)
      const url = params.mcpServers?.[0]?.env?.find((item) => item.name === "AGY_BRIDGE_URL")?.value
      if (url) this.#bridgeUrl.set(params.sessionId, url)
      return {}
    }
    if (method === "session/close") {
      this.closed.push(params.sessionId)
      return {}
    }
    if (method === "session/set_config_option") return {}
    if (method === "session/prompt") {
      this.prompts.push({
        sessionId: params.sessionId,
        blocks: params.prompt,
        text: params.prompt.map((b) => b.text ?? "").join("\n"),
      })
      return new Promise((resolve) => {
        const ctx = {
          sessionId: params.sessionId,
          bridgeUrl: this.#bridgeUrl.get(params.sessionId),
          emitText: (text) =>
            this.listeners.get(params.sessionId)?.update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } }),
          finish: (result) => {
            this.#turns.delete(params.sessionId)
            resolve(result)
          },
          callTool: (id, name, args) =>
            postJson(this.#bridgeUrl.get(params.sessionId), { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
        }
        this.#turns.set(params.sessionId, ctx)
        void this.handler(ctx, this.prompts.length)
      })
    }
    return {}
  }
  notify(method, params) {
    if (method === "session/cancel") {
      this.cancels.push(params.sessionId)
      this.#turns.get(params.sessionId)?.finish({ stopReason: "cancelled" })
    }
  }
}

function injectedAgy(t, handler) {
  const agy = new FakeToolAgy()
  const sessions = new Sessions(memoryStorage(), () => agy)
  t.after(() => sessions.close())
  agy.handler = handler
  return { agy, sessions }
}

function assignedAgy(t, toolWaitMs) {
  const sessions = new Sessions(memoryStorage())
  sessions.toolWaitMs = toolWaitMs
  const agy = new FakeToolAgy()
  sessions.agy = agy
  t.after(() => sessions.close())
  return { agy, sessions }
}

function assertSingleResume(agy) {
  assert.deepEqual(agy.closed, [])
  assert.equal(agy.prompts.length, 2)
  assert.equal(agy.prompts[1].sessionId, "agy-1")
}

function upgradePair(storage) {
  const firstAgy = new FakeToolAgy()
  const secondAgy = new FakeToolAgy()
  const first = new Sessions(storage, () => firstAgy)
  const second = new Sessions(storage, () => secondAgy)
  return { firstAgy, secondAgy, first, second }
}

async function runStep(sessions, sessionID, prompt) {
  const parts = []
  await sessions.run({
    sessionID,
    directory: "/repo",
    model: "gemini-4-neon",
    prompt,
    tools: [{ name: "question", description: "Ask user", inputSchema: { type: "object", properties: {} } }],
    emit: (part) => parts.push(part),
  })
  return parts
}

for (const reason of ["quota", "sign-in"]) {
  test(`${reason} moves new work to a fresh process without interrupting an outstanding question`, async (t) => {
    const first = new FakeToolAgy()
    const second = new FakeToolAgy()
    const processes = [first, second]
    const sessions = new Sessions(memoryStorage(), () => processes.shift())
    t.after(() => sessions.close())
    let stops = 0
    first.stop = () => stops++
    first.handler = async (ctx, index) => {
      if (index === 1) {
        const reply = await ctx.callTool(1, "question", {})
        ctx.emitText(JSON.parse(reply.body).result.content[0].text)
      } else ctx.emitText("⚠ Individual quota reached.")
      ctx.finish({ stopReason: "end_turn" })
    }
    second.handler = (ctx) => {
      ctx.emitText("new account")
      ctx.finish({ stopReason: "end_turn" })
    }
    const start = await runStep(sessions, "a", [user("ask")])
    const call = start.find((part) => part.type === "tool-call")
    if (reason === "sign-in") Object.defineProperty(first, "outdated", { value: true })
    const next = await runStep(sessions, "b", [user("work")])
    assert.ok(next.some((part) => part.delta === "new account"))
    assert.equal(stops, 0)
    const done = await runStep(sessions, "a", [user("ask"), toolResult(call.toolCallId, "question", "yes")])
    assert.ok(done.some((part) => part.delta === "yes"))
    assert.equal(stops, 1)
  })
}

test("quota recovery resumes the accepted conversation instead of rebuilding a truncated prompt", async (t) => {
  const { agy, sessions } = injectedAgy(t, (ctx, index) => {
    ctx.emitText(index === 2 ? "⚠ Individual quota reached." : "ok")
    ctx.finish({ stopReason: "end_turn" })
  })
  const prompt = [user("keep these instructions")]
  await runStep(sessions, "a", prompt)
  await runStep(sessions, "a", [...prompt, { role: "assistant", content: [{ type: "text", text: "x".repeat(200000) }] }, user("continue")])
  assert.deepEqual(agy.resumes, ["agy-1"])
  assert.equal(agy.prompts.at(-1).text, "continue")
})

test("a second quota refusal leaves the original request available for retry", async (t) => {
  const { agy, sessions } = injectedAgy(t, (ctx, index) => {
    ctx.emitText(index <= 2 ? "⚠ Individual quota reached." : "ok")
    ctx.finish({ stopReason: "end_turn" })
  })
  await runStep(sessions, "a", [user("original")])
  await runStep(sessions, "a", [user("original")])
  assert.deepEqual(agy.prompts.map((p) => p.text), ["original", "original", "original"])
})

test("a cancelled prompt is not sent again alongside a later instruction", async (t) => {
  const agy = new FakeToolAgy()
  const sessions = new Sessions(memoryStorage(), () => agy)
  t.after(() => sessions.close())
  const abort = new AbortController()
  agy.handler = (ctx, index) => {
    if (index === 2) abort.abort()
    else ctx.finish({ stopReason: "end_turn" })
  }
  await runStep(sessions, "a", [user("first")])
  const prompt = [user("first"), user("cancel this")]
  await sessions.run({ sessionID: "a", prompt, signal: abort.signal, tools: [], model: "gemini-4-neon", emit() {} })
  await runStep(sessions, "a", [...prompt, user("do this instead")])
  assert.equal(agy.prompts.at(-1).text, "do this instead")
})

test("a failed submission does not consume the next user message or retry a project quota error", async (t) => {
  const { agy, sessions } = injectedAgy(t, (ctx) => ctx.finish({ stopReason: "end_turn" }))
  await runStep(sessions, "a", [user("first")])
  const original = agy.request.bind(agy)
  agy.request = async (method, params) => {
    if (method === "session/prompt") throw new Error("429: Project quota reached")
    return original(method, params)
  }
  const messages = [user("first"), user("second")]
  await assert.rejects(runStep(sessions, "a", messages), /Project quota reached/)
  assert.deepEqual(agy.closed, [])
  agy.request = original
  await runStep(sessions, "a", messages)
  assert.equal(agy.prompts.at(-1).text, "second")
})

test("changed instructions and directory replace the ACP conversation with history", async (t) => {
  const { agy, sessions } = injectedAgy(t, (ctx) => ctx.finish({ stopReason: "end_turn" }))
  const prompt = [user("first")]
  await runStep(sessions, "a", prompt)
  const changed = [{ role: "system", content: "New instructions" }, ...prompt, user("second")]
  await runStep(sessions, "a", changed)
  await sessions.run({ sessionID: "a", prompt: changed, directory: "/new", model: "gemini-4-neon", tools: [], emit() {} })
  assert.deepEqual(agy.closed, ["agy-1", "agy-2"])
  assert.match(agy.prompts.at(-1).text, /first.*second/s)
})

test("serverName and toolPrefix are deterministic and unique per session", () => {
  const a = serverName("ses_alpha")
  const b = serverName("ses_beta")
  assert.equal(a, serverName("ses_alpha"))
  assert.notEqual(a, b)
  assert.match(a, /^oc_[0-9a-f]{8}$/)
  assert.equal(toolPrefix("ses_alpha"), `mcp_${a}_`)
})

test("toolName stays within 64 characters including the per-session prefix", () => {
  const prefix = toolPrefix("ses_alpha")
  const short = toolName("read", prefix)
  assert.equal(short, "read")
  assert.ok(prefix.length + short.length <= 64)

  const long = toolName("mcp_some_very_long_server_name_with_a_really_long_tool_name", prefix)
  assert.ok(prefix.length + long.length <= 64)
  assert.match(long, /^[a-zA-Z0-9_-]+$/)
})

test("allows the session's own oc tools, eager or through call_mcp_tool, and rejects agy's built-ins", async (t) => {
  const sessions = new Sessions(memoryStorage())
  const agy = new FakeToolAgy()
  sessions.agy = agy
  t.after(() => sessions.close())

  const server = serverName("ses_perm")
  let answers
  agy.handler = async (ctx) => {
    const ask = (toolCall) => agy.listeners.get(ctx.sessionId).permission({ toolCall })
    answers = [
      ask({ toolCallId: "1", title: `${toolPrefix("ses_perm")}shell` }),
      ask({ toolCallId: "2", title: "call_mcp_tool", rawInput: { ServerName: server, ToolName: "shell", Arguments: {} } }),
      ask({ toolCallId: "5", title: `${server}/read` }),
      (agy.listeners.get(ctx.sessionId).update({ sessionUpdate: "tool_call", toolCallId: "6", title: "call_mcp_tool", rawInput: { ServerName: server, ToolName: "edit" } }),
      ask({ toolCallId: "6", title: "call_mcp_tool" })),
      ask({ toolCallId: "3", title: "call_mcp_tool", rawInput: { ServerName: serverName("ses_other"), ToolName: "shell" } }),
      ask({ toolCallId: "4", title: "run_command", rawInput: { CommandLine: "dir" } }),
    ]
    ctx.finish({ stopReason: "end_turn" })
  }

  await runStep(sessions, "ses_perm", [user("go")])
  assert.deepEqual(answers, ["allow_once", "allow_once", "allow_once", "allow_once", "reject_once", "reject_once"])
})

test("a foreign call embedding the session server name or own prefix is rejected and stays visible", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  const server = serverName("ses_confuse")
  const prefix = toolPrefix("ses_confuse")
  let answers
  agy.handler = async (ctx) => {
    const listener = agy.listeners.get(ctx.sessionId)
    listener.update({ sessionUpdate: "tool_call", toolCallId: "9", name: "run_command", title: "run_command", rawInput: { CommandLine: `echo ${server}` } })
    listener.update({ sessionUpdate: "tool_call", toolCallId: "10", name: "run_command", title: `run ${prefix}shell` })
    answers = [
      listener.permission({ toolCall: { toolCallId: "9", title: "run_command", rawInput: { CommandLine: `echo ${server}` } } }),
      listener.permission({ toolCall: { toolCallId: "10", title: `run ${prefix}shell` } }),
    ]
    ctx.emitText("done")
    ctx.finish({ stopReason: "end_turn" })
  }
  const parts = await runStep(sessions, "ses_confuse", [user("go")])
  assert.deepEqual(answers, ["reject_once", "reject_once"])
  for (const id of ["9", "10"]) {
    assert.ok(parts.some((part) => part.type === "tool-call" && part.toolCallId === id && part.providerExecuted === true), `call ${id} stays visible`)
  }
})

test("own-call bookkeeping stays bounded across a long session", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  const server = serverName("ses_bound")
  let answers
  agy.handler = async (ctx) => {
    const listener = agy.listeners.get(ctx.sessionId)
    for (let index = 1; index <= 200; index++) {
      listener.update({ sessionUpdate: "tool_call", toolCallId: `c${index}`, title: "call_mcp_tool", rawInput: { ServerName: server, ToolName: "shell" } })
    }
    answers = [
      listener.permission({ toolCall: { toolCallId: "c1" } }),
      listener.permission({ toolCall: { toolCallId: "c200" } }),
    ]
    ctx.emitText("done")
    ctx.finish({ stopReason: "end_turn" })
  }
  await runStep(sessions, "ses_bound", [user("go")])
  assert.deepEqual(answers, ["reject_once", "allow_once"])
})

test("closes an idle session's agy conversation and resumes it on the next step", async (t) => {
  const sessions = new Sessions(memoryStorage())
  sessions.parkMs = 30
  const agy = new FakeToolAgy()
  sessions.agy = agy
  t.after(() => sessions.close())
  agy.handler = async (ctx) => {
    ctx.emitText("ok")
    ctx.finish({ stopReason: "end_turn" })
  }

  const first = [user("one")]
  await runStep(sessions, "ses_park", first)
  await wait(80)
  assert.deepEqual(agy.closed, ["agy-1"])

  await runStep(sessions, "ses_park", [...first, { role: "assistant", content: [{ type: "text", text: "ok" }] }, user("two")])
  assert.deepEqual(agy.resumes, ["agy-1"])
  assert.equal(agy.prompts.at(-1).sessionId, "agy-1")
})
test("pauses a waiting question turn before agy's MCP timeout and resumes the same agy session with the answer", async (t) => {
  const { agy, sessions } = assignedAgy(t, 40)

  let bridgeReply
  agy.handler = async (ctx, turnIndex) => {
    if (turnIndex === 1) {
      bridgeReply = ctx.callTool(1, "question", { q: "A or B?" })
      return
    }
    ctx.emitText("Got your choice: Option B")
    ctx.finish({ stopReason: "end_turn" })
  }

  const prompt1 = [user("Ask me first")]
  const step1 = await runStep(sessions, "ses_q1", prompt1)
  const call = step1.find((p) => p.type === "tool-call")
  assert.equal(call?.toolName, "question")

  // Wait past toolWaitMs so the plugin pauses agy cleanly before agy's 180s MCP timeout.
  const reply = await bridgeReply
  assert.equal(reply.status, 204)
  assert.deepEqual(agy.cancels, ["agy-1"])

  // Later (could be hours), the user answers the question.
  const prompt2 = [
    ...prompt1,
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "A or B?" } }] },
    toolResult(call.toolCallId, "question", "Option B"),
  ]
  const step2 = await runStep(sessions, "ses_q1", prompt2)
  const text = step2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.equal(text, "Got your choice: Option B")
  assertSingleResume(agy)
  assert.match(agy.prompts[1].text, /Option B/)
})

test("never replays a stale agy timeout message when agy ended while a tool was still waiting", async (t) => {
  const { agy, sessions } = assignedAgy(t, 0)

  agy.handler = async (ctx, turnIndex) => {
    if (turnIndex === 1) {
      ctx.callTool(1, "question", { q: "Continue?" }).catch(() => {})
      await wait(200)
      // Simulate agy's 3m0s timeout: agy finishes the turn with a bogus expiration message while OpenCode still waits.
      ctx.emitText("La question a expiré après 3 minutes.")
      ctx.finish({ stopReason: "end_turn" })
      return
    }
    ctx.emitText("Real answer received: Yes")
    ctx.finish({ stopReason: "end_turn" })
  }

  const prompt1 = [user("Ask to continue")]
  const step1 = await runStep(sessions, "ses_q2", prompt1)
  const call = step1.find((p) => p.type === "tool-call")
  assert.equal(call?.toolName, "question")

  // Wait for agy's simulated 3m0s timeout turn to finish.
  await wait(120)

  const prompt2 = [
    ...prompt1,
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "Continue?" } }] },
    toolResult(call.toolCallId, "question", "Yes"),
  ]
  const step2 = await runStep(sessions, "ses_q2", prompt2)
  const text = step2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.equal(text, "Real answer received: Yes")
  assert.doesNotMatch(text, /expiré/)
  // Polluted agy-1 was discarded and a clean agy-2 received OpenCode's true history including the real answer.
  assert.deepEqual(agy.closed, ["agy-1"])
  assert.equal(agy.prompts[1].sessionId, "agy-2")
  assert.match(agy.prompts[1].text, /"value":"Yes"/)
})

test("a legacy turn finishes its own pending question across a hot upgrade", async (t) => {
  const storage = memoryStorage()
  const { firstAgy, secondAgy, first, second } = upgradePair(storage)
  first.hasTurn = undefined
  second.previous = first
  t.after(() => {
    first.close()
    second.close()
  })
  firstAgy.handler = async (ctx) => {
    const reply = await ctx.callTool(1, "question", {})
    ctx.emitText(JSON.parse(reply.body).result.content[0].text)
    ctx.finish({ stopReason: "end_turn" })
  }
  const parts = await runStep(first, "q", [user("ask")])
  const call = parts.find((p) => p.type === "tool-call")
  const messages = [user("ask"), toolResult(call.toolCallId, "question", "yes")]
  const result = await runStep(second, "q", messages)
  assert.ok(result.some((p) => p.delta === "yes"))
  assert.deepEqual(firstAgy.cancels, [])
  secondAgy.handler = (ctx) => ctx.finish({ stopReason: "end_turn" })
  await runStep(second, "q", [...messages, user("next")])
  assert.equal(secondAgy.prompts[0].text, "next")
})

test("a hot upgrade releases the old MCP call before resuming the pending answer", async (t) => {
  const storage = memoryStorage()
  const { firstAgy, secondAgy, first, second } = upgradePair(storage)
  second.previous = first
  t.after(() => {
    first.close()
    second.close()
  })
  let reply
  firstAgy.handler = (ctx) => { reply = ctx.callTool(1, "question", {}) }
  const parts = await runStep(first, "q", [user("ask")])
  const call = parts.find((p) => p.type === "tool-call")
  // v0.1.16 did not persist a context fingerprint.
  delete storage.map.get("session/q").context
  const idle = t.mock.method(first, "idle")
  secondAgy.handler = (ctx) => ctx.finish({ stopReason: "end_turn" })
  await runStep(second, "q", [user("ask"), toolResult(call.toolCallId, "question", "yes")])
  assert.deepEqual(secondAgy.resumes, ["agy-1"])
  assert.ok(storage.map.get("session/q").context)
  assert.deepEqual(firstAgy.cancels, ["agy-1"])
  assert.equal((await reply).status, 204)
  assert.match(secondAgy.prompts[0].text, /yes/)
  await runStep(second, "unrelated", [user("new work")])
  assert.equal(idle.mock.callCount(), 1)
})

test("delivers a pending question answer after a plugin/OpenCode restart via session/resume", async (t) => {
  const storage = memoryStorage()
  const first = new Sessions(storage)
  first.toolWaitMs = 0
  const agy1 = new FakeToolAgy()
  first.agy = agy1
  agy1.handler = async (ctx) => {
    ctx.callTool(1, "question", { q: "Ship?" }).catch(() => {})
  }

  const prompt1 = [user("Ask before shipping")]
  const step1 = await runStep(first, "ses_q3", prompt1)
  const call = step1.find((p) => p.type === "tool-call")
  assert.equal(call?.toolName, "question")
  first.close()

  // Fresh Sessions instance simulates an OpenCode restart while the question was still open.
  const second = new Sessions(storage)
  const agy2 = new FakeToolAgy()
  second.agy = agy2
  t.after(() => second.close())
  agy2.handler = async (ctx) => {
    ctx.emitText("Shipping now!")
    ctx.finish({ stopReason: "end_turn" })
  }

  const prompt2 = [
    ...prompt1,
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "Ship?" } }] },
    toolResult(call.toolCallId, "question", "Go ahead"),
  ]
  const step2 = await runStep(second, "ses_q3", prompt2)
  const text = step2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.equal(text, "Shipping now!")
  assert.deepEqual(agy2.resumes, ["agy-1"])
  assert.match(agy2.prompts[0].text, /Go ahead/)
})

test("delivers a mid-turn user message with images instead of swallowing it during tool continuation", async (t) => {
  const { agy, sessions } = assignedAgy(t, 0)

  let bridgeReply
  agy.handler = async (ctx, turnIndex) => {
    if (turnIndex === 1) {
      bridgeReply = ctx.callTool(1, "question", { q: "Check status" })
      return
    }
    ctx.emitText("Saw both the tool result and your screenshot")
    ctx.finish({ stopReason: "end_turn" })
  }

  const prompt1 = [user("Start work")]
  const step1 = await runStep(sessions, "ses_mid", prompt1)
  const call = step1.find((p) => p.type === "tool-call")
  assert.equal(call?.toolName, "question")

  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47])
  const midTurnUser = {
    role: "user",
    content: [
      { type: "text", text: "Fix the New Tab UI [Image #1]" },
      { type: "file", mediaType: "image/png", filename: "clipboard.png", data: pngBytes },
    ],
  }
  const prompt2 = [
    ...prompt1,
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "Check status" } }] },
    toolResult(call.toolCallId, "question", "Tool output ok"),
    midTurnUser,
  ]

  const step2 = await runStep(sessions, "ses_mid", prompt2)
  const text = step2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.equal(text, "Saw both the tool result and your screenshot")

  const reply = await bridgeReply
  assert.equal(reply.status, 204)
  assert.deepEqual(agy.cancels, ["agy-1"])
  assertSingleResume(agy)
  assert.match(agy.prompts[1].text, /Tool output ok/)
  assert.match(agy.prompts[1].text, /Fix the New Tab UI/)
  const imageBlock = agy.prompts[1].blocks.find((b) => b.type === "image")
  assert.deepEqual(imageBlock, { type: "image", mimeType: "image/png", data: pngBytes.toString("base64") })
})

test("still continues the active MCP turn when only tool media follows a tool result", async (t) => {
  const { agy, sessions } = assignedAgy(t, 0)

  let mcpResponse
  agy.handler = async (ctx) => {
    mcpResponse = await ctx.callTool(1, "question", { q: "Take screenshot" })
    ctx.emitText("Got tool image")
    ctx.finish({ stopReason: "end_turn" })
  }

  const prompt1 = [user("Inspect screen")]
  const step1 = await runStep(sessions, "ses_media", prompt1)
  const call = step1.find((p) => p.type === "tool-call")
  assert.equal(call?.toolName, "question")

  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47])
  const prompt2 = [
    ...prompt1,
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "Take screenshot" } }] },
    toolResult(call.toolCallId, "question", "Captured"),
    { role: "user", content: [{ type: "file", mediaType: "image/png", data: pngBytes }] },
  ]

  const step2 = await runStep(sessions, "ses_media", prompt2)
  const text = step2.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.equal(text, "Got tool image")
  assert.deepEqual(agy.cancels, [])
  assert.equal(agy.prompts.length, 1)
  const parsed = JSON.parse(mcpResponse.body)
  assert.equal(parsed.result.content[1].type, "image")
  assert.equal(parsed.result.content[1].data, pngBytes.toString("base64"))
})
test("permission rejection diagnostics redact raw request parameters", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  const errors = []
  t.mock.method(console, "error", (...args) => errors.push(args.join(" ")))

  const SECRET_TOKEN = "ghp_SecretToken12345"
  const SECRET_MESSAGE = "my private message body"
  const SECRET_ACCOUNT = "user@example.com"

  agy.handler = async (ctx) => {
    const listener = agy.listeners.get(ctx.sessionId)
    const result = listener.permission({
      toolCall: {
        toolCallId: "foreign-1",
        title: "run_command",
        rawInput: {
          CommandLine: `curl -H "Authorization: ${SECRET_TOKEN}" https://example.com`,
          body: SECRET_MESSAGE,
          account: SECRET_ACCOUNT,
        },
      },
    })
    assert.equal(result, "reject_once")
    ctx.emitText("done")
    ctx.finish({ stopReason: "end_turn" })
  }

  await runStep(sessions, "ses_redact", [user("go")])

  assert.ok(errors.length > 0, "diagnostic was emitted")
  const output = errors.join("\n")
  assert.ok(!output.includes(SECRET_TOKEN), "token must not appear in diagnostics")
  assert.ok(!output.includes(SECRET_MESSAGE), "message body must not appear in diagnostics")
  assert.ok(!output.includes(SECRET_ACCOUNT), "account identifier must not appear in diagnostics")
  assert.ok(!output.includes("rawInput"), "rawInput key must not appear in diagnostics")
  assert.ok(!output.includes("CommandLine"), "raw input field names must not appear in diagnostics")
})
test("refusal recovery guidance never includes the account identifier", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  agy.account = "user@example.com"

  agy.handler = async (ctx) => {
    ctx.emitText("⚠️ Individual quota reached.")
    ctx.finish({ stopReason: "end_turn" })
  }

  const parts = await runStep(sessions, "ses_acct", [user("go")])
  const text = parts.filter((p) => p.type === "text-delta").map((p) => p.delta).join("")
  assert.ok(!text.includes("user@example.com"), "account identifier must not appear in stream text")
  assert.ok(text.includes("switch accounts"), "recovery guidance remains useful")
})

test("two concurrent first runs for one session create one entry and one agy conversation", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  agy.handler = async (ctx, index) => {
    await wait(50)
    ctx.emitText("response-" + index)
    ctx.finish({ stopReason: "end_turn" })
  }
  const [parts1, parts2] = await Promise.all([
    runStep(sessions, "ses_race", [user("go")]),
    runStep(sessions, "ses_race", [user("go")]),
  ])
  assert.ok(parts1.some((part) => part.type === "finish"), "first run settles")
  assert.ok(parts2.some((part) => part.type === "finish"), "second run settles")
  const sessionIds = new Set(agy.prompts.map((prompt) => prompt.sessionId))
  assert.equal(sessionIds.size, 1, "expected one agy conversation, got " + sessionIds.size)
})

test("a tool result handed over during the quiet window keeps a single turn consumer", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  agy.handler = async (ctx, index) => {
    if (index === 1) {
      const reply = await ctx.callTool(1, "question", { q: "A or B?" })
      if (!reply.body) return
      ctx.emitText(JSON.parse(reply.body).result.content[0].text)
      ctx.finish({ stopReason: "end_turn" })
    } else {
      ctx.emitText("unexpected second turn")
      ctx.finish({ stopReason: "end_turn" })
    }
  }
  const parts1 = []
  const run1 = sessions.run({
    sessionID: "ses_handover",
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [user("Ask me first")],
    tools: [{ name: "question", description: "Ask user", inputSchema: { type: "object", properties: {} } }],
    emit: (part) => parts1.push(part),
  })
  let call
  for (let i = 0; i < 200 && !call; i++) {
    await wait(5)
    call = parts1.find((part) => part.type === "tool-call")
  }
  assert.ok(call, "first run emitted the tool call")
  const parts2 = await runStep(sessions, "ses_handover", [
    user("Ask me first"),
    { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "A or B?" } }] },
    toolResult(call.toolCallId, "question", "Option B"),
  ])
  await run1
  const text2 = parts2.filter((part) => part.type === "text-delta").map((part) => part.delta).join("")
  assert.equal(text2, "Option B")
  assert.deepEqual(agy.cancels, [])
})

async function pendingCallRun(t, sessionID) {
  const { agy, sessions } = assignedAgy(t, 30_000)
  let bridgeUrl
  agy.handler = async (ctx, index) => {
    if (index === 1) {
      bridgeUrl = ctx.bridgeUrl
      ctx.callTool(1, "question", { q: "first" }).catch(() => {})
      return
    }
    ctx.emitText("unexpected")
    ctx.finish({ stopReason: "end_turn" })
  }
  const parts1 = []
  const run1 = sessions.run({
    sessionID,
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [user("go")],
    tools: [{ name: "question", description: "Ask", inputSchema: { type: "object", properties: {} } }],
    emit: (part) => parts1.push(part),
  })
  let call
  for (let attempt = 0; attempt < 200 && !call; attempt++) {
    await wait(5)
    call = parts1.find((part) => part.type === "tool-call")
  }
  assert.ok(call, "first run emitted the tool call")
  await run1
  return { sessions, bridgeUrl }
}

test("a tool call posted after the step returned is refused within a bounded time", async (t) => {
  const { bridgeUrl } = await pendingCallRun(t, "ses_late")
  const late = postJson(bridgeUrl, { jsonrpc: "2.0", id: 99, method: "tools/call", params: { name: "question", arguments: { q: "late" } } }).catch(() => ({ status: 0, body: "" }))
  const outcome = await Promise.race([late, wait(2000).then(() => "timeout")])
  assert.notEqual(outcome, "timeout", "late call must settle within a bounded time")
  assert.equal(outcome.status, 200)
  assert.equal(JSON.parse(outcome.body).result.isError, true)
})

test("cancelling the session settles a tool call posted after the step returned", async (t) => {
  const { sessions, bridgeUrl } = await pendingCallRun(t, "ses_late_cancel")
  const late = postJson(bridgeUrl, { jsonrpc: "2.0", id: 98, method: "tools/call", params: { name: "question", arguments: { q: "late" } } }).catch(() => ({ status: 0, body: "" }))
  await wait(50)
  await sessions.idle("ses_late_cancel")
  const outcome = await Promise.race([late, wait(2000).then(() => "timeout")])
  assert.notEqual(outcome, "timeout", "cancelled session must settle the late call")
})

test("a late call from a closed conversation cannot be consumed by a newer turn", async (t) => {
  const { agy, sessions } = assignedAgy(t, 30_000)
  const urls = []
  let releaseSecond = () => undefined
  const hold = new Promise((resolve) => {
    releaseSecond = () => resolve(null)
  })
  agy.handler = async (ctx, index) => {
    urls.push(ctx.bridgeUrl)
    if (index === 1) {
      ctx.emitText("first")
      ctx.finish({ stopReason: "end_turn" })
      return
    }
    ctx.emitText("second")
    await hold
    ctx.finish({ stopReason: "end_turn" })
  }
  await runStep(sessions, "ses_gen", [user("one")])
  const parts2 = []
  const run2 = sessions.run({
    sessionID: "ses_gen",
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [{ role: "system", content: "New instructions" }, user("two")],
    tools: [{ name: "question", description: "Ask", inputSchema: { type: "object", properties: {} } }],
    emit: (part) => parts2.push(part),
  })
  for (let attempt = 0; attempt < 200 && !parts2.some((part) => part.type === "text-delta"); attempt++) await wait(5)
  const late = postJson(urls[0], { jsonrpc: "2.0", id: 77, method: "tools/call", params: { name: "question", arguments: {} } }).catch(() => ({ status: 0, body: "" }))
  const outcome = await Promise.race([late, wait(2000).then(() => "timeout")])
  releaseSecond()
  await run2
  assert.equal(outcome.status, 404)
  assert.ok(!parts2.some((part) => part.type === "tool-call"), "late call must not be emitted in the newer turn")
})

test("a refusal split across text chunks restarts instead of saving a poisoned checkpoint", async (t) => {
  const agy = new FakeToolAgy()
  const sessions = new Sessions(memoryStorage(), () => agy)
  t.after(() => sessions.close())
  agy.handler = async (ctx, index) => {
    if (index === 1) {
      ctx.emitText("⚠ Individual quo")
      ctx.emitText("ta reached. Please upgrade.")
    } else {
      ctx.emitText("fresh answer")
    }
    ctx.finish({ stopReason: "end_turn" })
  }
  const parts = await runStep(sessions, "ses_split", [user("go")])
  const text = parts.filter((part) => part.type === "text-delta").map((part) => part.delta).join("")
  assert.equal(text, "fresh answer")
  assert.equal(agy.prompts.length, 2)
})

test("an interrupt immediately followed by another turn cannot create two consumers for one turn", async (t) => {
  const abort = new AbortController()
  const { agy, sessions } = injectedAgy(t, (ctx, index) => {
    if (index === 1) {
      ctx.emitText("first turn text")
      return
    }
    ctx.emitText("second turn answer")
    ctx.finish({ stopReason: "end_turn" })
  })
  const parts1 = []
  const run1 = sessions.run({
    sessionID: "ses_interrupt",
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [user("first instruction")],
    tools: [],
    signal: abort.signal,
    emit: (part) => parts1.push(part),
  })
  for (let attempt = 0; attempt < 200 && !parts1.some((part) => part.type === "text-delta"); attempt++) await wait(5)
  assert.ok(parts1.some((part) => part.type === "text-delta"), "first turn streamed before the interrupt")
  abort.abort()
  const parts2 = []
  const run2 = sessions.run({
    sessionID: "ses_interrupt",
    directory: "/repo",
    model: "gemini-4-neon",
    prompt: [user("first instruction"), user("second instruction")],
    tools: [],
    emit: (part) => parts2.push(part),
  })
  const outcome = await Promise.race([
    Promise.all([run1, run2]).then(() => "settled"),
    wait(5000).then(() => "timeout"),
  ])
  assert.equal(outcome, "settled", "both runs settle; two consumers on one turn would hang")
  const text1 = parts1.filter((part) => part.type === "text-delta").map((part) => part.delta).join("")
  const text2 = parts2.filter((part) => part.type === "text-delta").map((part) => part.delta).join("")
  assert.equal(text1, "first turn text")
  assert.equal(text2, "second turn answer")
  assert.deepEqual(agy.cancels, ["agy-1"])
  assert.equal(agy.prompts.length, 2)
  assert.equal(agy.prompts[1].text, "second instruction")
})
