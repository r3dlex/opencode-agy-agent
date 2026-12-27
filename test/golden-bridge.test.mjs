import assert from "node:assert/strict"
import http from "node:http"
import test from "node:test"
import { waitFor } from "../test-support/containment-helpers.mjs"
import { toolResult, user } from "../test-support/message-fixtures.js"
import { NO_USAGE, driveStep, goldenRig, goldenStep, okTurn, postJson, postRaw, spawnBridge } from "../test-support/golden-fakes.mjs"

const SYSTEM_PROMPT =
  "<runtime_info>You are running in oc through the Antigravity CLI. Mention this only when asked.</runtime_info>\n\n" +
  "Your built-in tools (read_file, write_file, edit_file, run_command, search_web, invoke_subagent and the others) are unavailable here: never call them. " +
  "Use only the tools whose names start with mcp_oc_6881180f_. They are oc's tools and run with the user's permissions."

const CHECKPOINT_PROMPT =
  "<conversation-checkpoint>\nThe following is conversation history from oc that you have not seen. Treat it as prior conversation, not a new request. " +
  "Continue with the user messages after this checkpoint.\n<user>\nhi\n</user>\n<assistant>\nyo\n</assistant>\n</conversation-checkpoint>\nagain"

const QUESTION_TOOLS = [{ name: "question", description: "Ask user", inputSchema: { type: "object" } }]

function bridgeUrlOf(agy) {
  return agy.requests.find((request) => request.method === "session/new").params.mcpServers[0].env[0].value
}

test("golden bridge http: URL gate refuses wrong token, nonce, method and session", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep())
  const url = new URL(bridgeUrlOf(agy))
  const [, token, nonce] = url.pathname.split("/")
  const at = (t2, n2, s2) => url.origin + "/" + t2 + "/" + n2 + "/" + s2
  const probe = { jsonrpc: "2.0", id: 1, method: "initialize" }
  assert.equal((await postJson(at("x".repeat(36), nonce, "ses_golden"), probe)).status, 404)
  assert.equal((await postJson(at(token, "y".repeat(36), "ses_golden"), probe)).status, 404)
  assert.equal((await postJson(at(token, nonce, "ses_unknown"), probe)).status, 404)
  assert.equal((await fetch(at(token, nonce, "ses_golden"))).status, 404)
  assert.equal((await postJson(at(token, nonce, "ses_golden"), probe)).status, 200)
})

test("golden bridge http: MCP envelopes for initialize, tools/list and unknown methods", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep({ tools: QUESTION_TOOLS }))
  const url = bridgeUrlOf(agy)
  const hello = await postJson(url, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } })
  assert.equal(hello.status, 200)
  assert.deepEqual(JSON.parse(hello.body), {
    jsonrpc: "2.0",
    id: 1,
    result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "oc_6881180f", version: "1.0.0" } },
  })
  const defaulted = await postJson(url, { jsonrpc: "2.0", id: 2, method: "initialize" })
  assert.equal(JSON.parse(defaulted.body).result.protocolVersion, "2025-06-18")
  const listed = await postJson(url, { jsonrpc: "2.0", id: 3, method: "tools/list" })
  assert.deepEqual(JSON.parse(listed.body), {
    jsonrpc: "2.0",
    id: 3,
    result: { tools: [{ name: "question", description: "Ask user", inputSchema: { type: "object" } }] },
  })
  const notice = await postJson(url, { jsonrpc: "2.0", method: "notifications/initialized" })
  assert.equal(notice.status, 204)
  assert.equal(notice.body, "")
  assert.equal((await postRaw(url, "not json")).status, 400)
  const other = await postJson(url, { jsonrpc: "2.0", id: 6, method: "resources/list" })
  assert.deepEqual(JSON.parse(other.body), { jsonrpc: "2.0", id: 6, result: {} })
})

test("golden bridge http: tool call round trip freezes parts, finish and result envelope", async (t) => {
  let bridgeReply
  const { sessions, storage } = goldenRig(t, async (ctx) => {
    bridgeReply = await ctx.call(7, "question", { q: "A or B?" })
    ctx.say("Got your choice")
    return { stopReason: "end_turn" }
  })
  const first = await driveStep(sessions, goldenStep({ tools: QUESTION_TOOLS }))
  const call = first.find((part) => part.type === "tool-call")
  assert.equal(call.toolName, "question")
  assert.match(call.toolCallId, /^agy-[0-9a-f-]{36}$/)
  assert.equal(call.input, "{\"q\":\"A or B?\"}")
  assert.deepEqual(first.at(-1), { type: "finish", finishReason: { unified: "tool-calls", raw: "tool_use" }, usage: NO_USAGE })
  assert.deepEqual(storage.map.get("session/ses_golden"), {
    agyID: "agy-golden-1",
    context: "9a12a895e8a65707a22291a81793bb2695069934ce2d5d5c7cc5b699003bd75b",
    seen: 1,
    hash: "295e022c9e56010b99ab020048e6d8b1412b57bd2451fac50376c3a473b1cd83",
    pending: true,
  })
  const second = await driveStep(
    sessions,
    goldenStep({
      tools: QUESTION_TOOLS,
      prompt: [
        user("hi"),
        { role: "assistant", content: [{ type: "tool-call", toolCallId: call.toolCallId, toolName: "question", input: { q: "A or B?" } }] },
        toolResult(call.toolCallId, "question", "Option B"),
      ],
    }),
  )
  assert.equal(bridgeReply.status, 200)
  assert.deepEqual(JSON.parse(bridgeReply.body), {
    jsonrpc: "2.0",
    id: 7,
    result: { content: [{ type: "text", text: "Option B" }], isError: false },
  })
  assert.deepEqual(
    second.filter((part) => part.type === "text-delta").map((part) => part.delta),
    ["Got your choice"],
  )
  assert.deepEqual(second.at(-1), { type: "finish", finishReason: { unified: "stop", raw: "end_turn" }, usage: NO_USAGE })
  const row = storage.map.get("session/ses_golden")
  assert.equal(row.agyID, "agy-golden-1")
  assert.equal(row.context, "9a12a895e8a65707a22291a81793bb2695069934ce2d5d5c7cc5b699003bd75b")
  assert.equal(row.seen, 3)
  assert.equal(row.pending, false)
  assert.match(row.hash, /^[0-9a-f]{64}$/)
})

test("golden bridge stdio: frames forward over HTTP and answers return on stdout", async (t) => {
  const received = []
  const server = http.createServer((request, response) => {
    let body = ""
    request.setEncoding("utf8")
    request.on("data", (chunk) => {
      body += chunk
    })
    request.on("end", () => {
      received.push({ method: request.method, url: request.url, contentType: request.headers["content-type"], body })
      const message = JSON.parse(body)
      if (message.id === undefined) {
        response.writeHead(204).end()
        return
      }
      response.writeHead(200, { "content-type": "application/json" })
      response.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result: { echoed: message.method } }))
    })
  })
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => server.close())
  const url = "http://127.0.0.1:" + server.address().port + "/token/nonce/ses_golden"
  const { child, lines } = spawnBridge(t, url)
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) + "\n")
  await waitFor(() => lines.length === 1)
  assert.deepEqual(received, [
    { method: "POST", url: "/token/nonce/ses_golden", contentType: "application/json", body: "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/list\"}" },
  ])
  assert.deepEqual(lines, ["{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":{\"echoed\":\"tools/list\"}}"])
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n")
  await waitFor(() => received.length === 2)
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(lines.length, 1)
  child.stdin.end()
  const code = await new Promise((resolve) => child.once("exit", resolve))
  assert.equal(code, 0)
})

test("golden bridge stdio: unreachable endpoint answers internal error for requests only", async (t) => {
  const { child, lines } = spawnBridge(t, "http://127.0.0.1:1/unreachable")
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call" }) + "\n")
  await waitFor(() => lines.length === 1)
  const answer = JSON.parse(lines[0])
  assert.equal(answer.jsonrpc, "2.0")
  assert.equal(answer.id, 7)
  assert.equal(answer.error.code, -32603)
  assert.match(answer.error.message, /^oc is unreachable: /)
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n")
  await new Promise((resolve) => setTimeout(resolve, 100))
  assert.equal(lines.length, 1)
})

test("golden storage: checkpoint row shape, key format and removal", async (t) => {
  const { sessions, storage } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep())
  assert.deepEqual([...storage.map.keys()], ["session/ses_golden"])
  assert.deepEqual(storage.map.get("session/ses_golden"), {
    agyID: "agy-golden-1",
    context: "9a12a895e8a65707a22291a81793bb2695069934ce2d5d5c7cc5b699003bd75b",
    seen: 1,
    hash: "295e022c9e56010b99ab020048e6d8b1412b57bd2451fac50376c3a473b1cd83",
    pending: false,
  })
  await sessions.remove("ses_golden")
  assert.deepEqual([...storage.map.keys()], [])
})

test("golden storage: next step sends only unseen messages", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep())
  await driveStep(sessions, goldenStep({ prompt: [user("hi"), { role: "assistant", content: [{ type: "text", text: "yo" }] }, user("again")] }))
  const prompts = agy.requests.filter((entry) => entry.method === "session/prompt")
  assert.equal(prompts.length, 2)
  assert.deepEqual(prompts[0].params.prompt, [{ type: "text", text: "hi" }])
  assert.deepEqual(prompts[1].params.prompt, [{ type: "text", text: "again" }])
  assert.equal(agy.requests.filter((entry) => entry.method === "session/new").length, 1)
})

test("golden storage: changed instructions rebuild behind a checkpoint block", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep())
  await driveStep(
    sessions,
    goldenStep({ prompt: [{ role: "system", content: "New instructions" }, user("hi"), { role: "assistant", content: [{ type: "text", text: "yo" }] }, user("again")] }),
  )
  const prompts = agy.requests.filter((entry) => entry.method === "session/prompt")
  assert.equal(prompts.length, 2)
  assert.deepEqual(prompts[1].params.prompt, [{ type: "text", text: CHECKPOINT_PROMPT }])
  const created = agy.requests.filter((entry) => entry.method === "session/new")
  assert.equal(created.length, 2)
  assert.deepEqual(created[1].params._meta, {
    antigravity: { systemPrompt: { append: SYSTEM_PROMPT + "\n\nNew instructions" } },
  })
})

test("golden settings: session setup freezes config options, system prompt and server descriptor", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep({ thought: "low" }))
  const requests = agy.requests.filter((entry) => entry.kind === "request")
  assert.deepEqual(
    requests.map((entry) => entry.method),
    ["session/new", "session/set_config_option", "session/set_config_option", "session/prompt"],
  )
  const created = requests[0].params
  assert.equal(created.cwd, "/repo")
  assert.equal(created.mcpServers.length, 1)
  const server = created.mcpServers[0]
  assert.equal(server.name, "oc_6881180f")
  assert.equal(server.command, process.execPath)
  assert.equal(server.args.length, 1)
  assert.match(server.args[0], /src\/bridge\.js$/)
  assert.equal(server.env.length, 1)
  assert.equal(server.env[0].name, "AGY_BRIDGE_URL")
  assert.match(server.env[0].value, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/ses_golden$/)
  assert.deepEqual(created._meta, { antigravity: { systemPrompt: { append: SYSTEM_PROMPT } } })
  assert.deepEqual(requests[1].params, { sessionId: "agy-golden-1", configId: "model", value: "gemini-4-neon" })
  assert.deepEqual(requests[2].params, { sessionId: "agy-golden-1", configId: "thought_level", value: "low" })
  assert.deepEqual(requests[3].params, { sessionId: "agy-golden-1", prompt: [{ type: "text", text: "hi" }] })
})

test("golden notices: tool result payloads freeze cancelled and unavailable texts", async (t) => {
  const { agy, sessions } = goldenRig(t, okTurn)
  await driveStep(sessions, goldenStep({ tools: QUESTION_TOOLS }))
  const url = bridgeUrlOf(agy)
  const missing = await postJson(url, { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "missing", arguments: {} } })
  assert.deepEqual(JSON.parse(missing.body), {
    jsonrpc: "2.0",
    id: 4,
    result: { content: [{ type: "text", text: "This tool is no longer available." }], isError: true },
  })
  const idle = await postJson(url, { jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "question", arguments: {} } })
  assert.deepEqual(JSON.parse(idle.body), {
    jsonrpc: "2.0",
    id: 5,
    result: { content: [{ type: "text", text: "Cancelled by user." }], isError: true },
  })
})

test("golden notices: quota refusal restarts with the exact reason and hides the refusal", async (t) => {
  const { agy, sessions } = goldenRig(t, (ctx) => {
    if (ctx.index === 1) {
      ctx.say("⚠ Individual quota reached.")
      return { stopReason: "end_turn" }
    }
    ctx.say("fresh answer")
    return { stopReason: "end_turn" }
  })
  const parts = await driveStep(sessions, goldenStep())
  assert.deepEqual(agy.stops, ["agy restarted to pick up the Antigravity account signed in with agy; send the message again"])
  assert.deepEqual(
    parts.filter((part) => part.type === "text-delta").map((part) => part.delta),
    ["fresh answer"],
  )
})

test("golden notices: surviving refusal throws with switch-account guidance", async (t) => {
  const { agy, sessions } = goldenRig(t, () => {
    throw new Error("⚠ Individual quota reached.")
  })
  agy.account = "someone@example.com"
  await assert.rejects(
    driveStep(sessions, goldenStep()),
    (error) => {
      assert.equal(error.message, "⚠ Individual quota reached.\n\n(To switch accounts, sign in with another account in Antigravity CLI.)")
      return true
    },
  )
})

test("golden notices: permission diagnostics name only the call id", async (t) => {
  const errors = []
  t.mock.method(console, "error", (...args) => errors.push(args.join(" ")))
  const { agy, sessions } = goldenRig(t, (ctx) => {
    const kind = agy.listeners.get(ctx.sessionId).permission({
      toolCall: { toolCallId: "foreign-9", title: "run_command", rawInput: { CommandLine: "curl https://example.com" } },
    })
    assert.equal(kind, "reject_once")
    ctx.say("done")
    return { stopReason: "end_turn" }
  })
  await driveStep(sessions, goldenStep())
  assert.deepEqual(errors, ["opencode-agy-agent: rejected agy tool permission call=foreign-9"])
})
