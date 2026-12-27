import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { APP_DATA_DIR, Agy, LOGIN_MARKER, executable, loginCommand, signIn } from "../src/acp.js"
import { fakeContainment, waitFor } from "../test-support/containment-helpers.mjs"
import { fakeChild, useAgyPath } from "../test-support/golden-fakes.mjs"

function startedAgy(t, child) {
  useAgyPath(t, "/sentinel/agy")
  const agy = new Agy({ containment: fakeContainment(), spawn: () => child })
  t.after(() => agy.stop())
  return agy
}

async function initialize(agy, child, result = {}) {
  const starting = agy.start()
  await waitFor(() => child.writes.length === 1)
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 1, result }) + "\n")
  await starting
}

test("golden acp: spawn args and initialize frame", async (t) => {
  useAgyPath(t, "/sentinel/agy")
  const child = fakeChild()
  const spawns = []
  const agy = new Agy({
    containment: fakeContainment(),
    spawn: (command, args, options) => {
      spawns.push({ command, args, options })
      return child
    },
  })
  t.after(() => agy.stop())
  const starting = agy.start()
  await waitFor(() => child.writes.length === 1)
  assert.deepEqual(spawns, [
    {
      command: "/sentinel/agy",
      args: ["acp", "--app-data-dir", "opencode-agent"],
      options: { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: true },
    },
  ])
  assert.equal(child.writes[0].endsWith("\n"), true)
  assert.deepEqual(JSON.parse(child.writes[0]), {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: "oc-agy-agent", version: "0.1.17" },
    },
  })
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { protocolVersion: 1, authMethods: [{ id: "oauth-personal" }] } }) + "\n")
  assert.deepEqual(await starting, { protocolVersion: 1, authMethods: [{ id: "oauth-personal" }] })
})

test("golden acp: request frames, result routing and AcpError shape", async (t) => {
  const child = fakeChild()
  const agy = startedAgy(t, child)
  await initialize(agy, child)
  const pending = agy.request("session/new", { cwd: "/work" })
  await waitFor(() => child.writes.length === 2)
  assert.deepEqual(JSON.parse(child.writes[1]), { jsonrpc: "2.0", id: 2, method: "session/new", params: { cwd: "/work" } })
  agy.notify("session/cancel", { sessionId: "s1" })
  await waitFor(() => child.writes.length === 3)
  assert.deepEqual(JSON.parse(child.writes[2]), { jsonrpc: "2.0", method: "session/cancel", params: { sessionId: "s1" } })
  child.stdout.write("not json\n\n")
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 2, result: { sessionId: "s1" } }) + "\n")
  assert.deepEqual(await pending, { sessionId: "s1" })
  const failing = agy.request("session/close", { sessionId: "s1" })
  await waitFor(() => child.writes.length === 4)
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 3, error: { code: -32000, message: "boom", data: { reason: "x" } } }) + "\n")
  const error = await failing.then(
    () => null,
    (caught) => caught,
  )
  assert.equal(error instanceof Error, true)
  assert.equal(error.message, "boom")
  assert.equal(error.code, -32000)
  assert.deepEqual(error.data, { reason: "x" })
})

test("golden acp: permission outcomes and update routing", async (t) => {
  const child = fakeChild()
  const agy = startedAgy(t, child)
  await initialize(agy, child)
  const seen = []
  agy.listeners.set("s1", {
    update: (update) => seen.push(update),
    permission: (params) => (params.toolCall?.toolCallId === "own-1" ? "allow_once" : "reject_once"),
    exit: () => {},
  })
  const ask = (id, sessionId, toolCallId, options) =>
    child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, method: "session/request_permission", params: { sessionId, toolCall: { toolCallId }, options } }) + "\n")
  ask(91, "s1", "foreign-1", [{ optionId: "allow-1", kind: "allow_once" }])
  ask(92, "s1", "foreign-2", [
    { optionId: "allow-1", kind: "allow_once" },
    { optionId: "reject-1", kind: "reject_once" },
  ])
  ask(93, "s1", "own-1", [{ optionId: "allow-1", kind: "allow_once" }])
  ask(94, "orphan", "foreign-3", [{ optionId: "allow-1", kind: "allow_once" }])
  await waitFor(() => child.writes.length === 5)
  assert.deepEqual(
    child.writes.slice(1).map((line) => JSON.parse(line)),
    [
      { jsonrpc: "2.0", id: 91, result: { outcome: { outcome: "cancelled" } } },
      { jsonrpc: "2.0", id: 92, result: { outcome: { outcome: "selected", optionId: "reject-1" } } },
      { jsonrpc: "2.0", id: 93, result: { outcome: { outcome: "selected", optionId: "allow-1" } } },
      { jsonrpc: "2.0", id: 94, result: { outcome: { outcome: "cancelled" } } },
    ],
  )
  child.stdout.write(
    JSON.stringify({ jsonrpc: "2.0", method: "session/update", params: { sessionId: "s1", update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } } } }) + "\n",
  )
  await waitFor(() => seen.length === 1)
  assert.deepEqual(seen, [{ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "hi" } }])
})

test("golden acp: unknown methods, notifications and exit", async (t) => {
  const child = fakeChild()
  const agy = startedAgy(t, child)
  await initialize(agy, child)
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: 77, method: "session/unsupported", params: {} }) + "\n")
  await waitFor(() => child.writes.length === 2)
  assert.deepEqual(JSON.parse(child.writes[1]), { jsonrpc: "2.0", id: 77, error: { code: -32601, message: "Method not supported" } })
  child.stdout.write(JSON.stringify({ jsonrpc: "2.0", method: "session/unsupported", params: {} }) + "\n")
  await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(child.writes.length, 2)
  const pending = agy.request("session/new", {})
  await waitFor(() => child.writes.length === 3)
  const exits = []
  agy.listeners.set("s1", { update: () => {}, permission: () => "reject_once", exit: (error) => exits.push(error.message) })
  child.emit("exit", 0)
  const error = await pending.then(
    () => null,
    (caught) => caught,
  )
  assert.equal(error.message, "agy exited with code 0")
  assert.deepEqual(exits, ["agy exited with code 0"])
  assert.equal(agy.running, false)
})

test("golden acp: login command variants, markers and executable override", (t) => {
  assert.equal(APP_DATA_DIR, "opencode-agent")
  assert.equal(LOGIN_MARKER, "agy-signed-in")
  const plain = loginCommand("/opt/node", "linux", false)
  assert.equal(plain.length, 2)
  assert.equal(plain[0], "/opt/node")
  assert.match(plain[1], /src\/login\.js$/)
  const bundled = loginCommand("/opt/opencode", "darwin", true)
  assert.deepEqual(bundled.slice(0, 3), ["/usr/bin/env", "BUN_BE_BUN=1", "/opt/opencode"])
  assert.match(bundled[3], /src\/login\.js$/)
  const windows = loginCommand("C:\\Tools\\opencode.exe", "win32", true)
  assert.deepEqual(windows.slice(0, 4), ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand"])
  const script = Buffer.from(windows[4], "base64").toString("utf16le")
  assert.equal(script.startsWith("$env:BUN_BE_BUN = '1'\n& 'C:\\Tools\\opencode.exe' '"), true)
  assert.equal(script.endsWith("'\nexit $LASTEXITCODE"), true)
  assert.match(script, /src\/login\.js/)
  useAgyPath(t, "/sentinel/agy")
  assert.equal(executable(), "/sentinel/agy")
})

test("golden acp: sign-in authenticate request and marker", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "golden-signin-"))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  const calls = []
  let stops = 0
  const agy = {
    start: async () => ({ authMethods: [{ id: "oauth-personal" }] }),
    stop: () => {
      stops += 1
    },
    request: async (method, params) => {
      calls.push({ method, params })
      const log = path.join(dir, "acp-login-1.log")
      fs.writeFileSync(log, "authenticated successfully as someone@example.com\n")
      fs.utimesSync(log, new Date(), new Date(Date.now() + 10000))
      return {}
    },
  }
  assert.equal(await signIn(agy, dir), "agy-signed-in")
  assert.deepEqual(calls, [{ method: "authenticate", params: { methodId: "oauth-personal" } }])
  assert.equal(fs.existsSync(path.join(dir, "agy-signed-in")), true)
  assert.equal(stops, 1)
  const refusing = { start: async () => ({ authMethods: [] }), stop: () => {}, request: async () => ({}) }
  await assert.rejects(signIn(refusing, dir), /does not offer Google browser sign-in over ACP/)
})
