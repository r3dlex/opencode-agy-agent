// One `agy acp` process for every OpenCode session, spoken to over ACP (JSON-RPC lines on stdio).
import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pkg from "../package.json" with { type: "json" }
import { runtimeContainment } from "./containment.js"

// A separate app-data folder keeps agy's own CLI settings and history out of OpenCode's sessions. The Google
// sign-in is not in it: every agy process reads the same OS keyring entry, the one `agy` and Antigravity write.
export const APP_DATA_DIR = "opencode-agent"
const LOG_DIR = path.join(os.homedir(), ".gemini", APP_DATA_DIR, "log")

// OpenCode runs connection commands without a terminal and stores their stdout as a key.
export const LOGIN_MARKER = "agy-signed-in"
const LOGIN_SCRIPT = fileURLToPath(new URL("./login.js", import.meta.url))
export function loginCommand(runtime = process.execPath, platform = process.platform, bun = Boolean(process.versions.bun)) {
  if (!bun) return [runtime, LOGIN_SCRIPT]
  // With the bundled OpenCode binary, opt in to Bun's script runner.
  if (platform !== "win32") return ["/usr/bin/env", "BUN_BE_BUN=1", runtime, LOGIN_SCRIPT]
  const quote = (arg) => `'${arg.replaceAll("'", "''")}'`
  const script = `$env:BUN_BE_BUN = '1'
& ${quote(runtime)} ${quote(LOGIN_SCRIPT)}
exit $LASTEXITCODE`
  return ["powershell.exe", "-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(script, "utf16le").toString("base64")]
}

// Browser sign-in records success explicitly. For terminal sign-in, read only recent agy login logs.
export function signedInSince(time, dir = LOG_DIR) {
  try {
    return fs.readdirSync(dir).some((name) => {
      if (name !== LOGIN_MARKER && !/^acp-login-.*\.log$/.test(name)) return false
      const file = path.join(dir, name)
      return fs.statSync(file).mtimeMs > time &&
        (name === LOGIN_MARKER || fs.readFileSync(file, "utf8").includes("authenticated successfully as "))
    })
  } catch {
    return false
  }
}

/**
 * @typedef {object} AgyListener
 * @property {(update: any) => void} update
 * @property {(params: any) => string} permission
 * @property {(error: any) => void} exit
 */
/**
 * @typedef {object} AgyProcess
 * @property {() => Promise<any>} start
 * @property {(method: string, params: any) => Promise<any>} request
 * @property {(method: string, params: any) => void} notify
 * @property {(reason?: string) => void} stop
 * @property {Map<string, AgyListener>} listeners
 * @property {boolean} outdated
 * @property {number} age
 * @property {string} [account]
 */
/** @param {Pick<AgyProcess, "start" | "stop" | "request">} agy */
export async function signIn(agy = new Agy(), dir = LOG_DIR, signal = AbortSignal.timeout(5 * 60_000)) {
  const abort = () => agy.stop("Antigravity Rust sign-in timed out. Try connecting again.")
  signal.throwIfAborted()
  signal.addEventListener("abort", abort, { once: true })
  try {
    const hello = await agy.start()
    if (!hello.authMethods?.some(({ id }) => id === "oauth-personal")) {
      throw new Error("This Antigravity CLI does not offer Google browser sign-in over ACP.")
    }
    const started = Date.now()
    await agy.request("authenticate", { methodId: "oauth-personal" })
    signal.throwIfAborted()
    if (!signedInSince(started, dir)) {
      throw new Error("Antigravity Rust sign-in did not complete; finish Google sign-in in the browser and try again")
    }
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, LOGIN_MARKER), "")
    return LOGIN_MARKER
  } finally {
    signal.removeEventListener("abort", abort)
    agy.stop()
  }
}

// The account an agy process signed in with, from its own log `acp-server-<time>-<pid>.log`.
export function signedInAccount(pid, dir = LOG_DIR) {
  try {
    const file = fs.readdirSync(dir).filter((name) => name.startsWith("acp-server-") && name.endsWith(`-${pid}.log`)).sort().at(-1)
    const text = file ? fs.readFileSync(path.join(dir, file), "utf8") : ""
    return [...text.matchAll(/authenticated successfully as (\S+)/g)].at(-1)?.[1]
  } catch {
    return undefined
  }
}

export function executable() {
  if (process.env.AGY_PATH) return process.env.AGY_PATH
  const installed =
    process.platform === "win32"
      ? path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local"), "agy", "bin", "agy.exe")
      : path.join(os.homedir(), ".local", "bin", "agy")
  return fs.existsSync(installed) ? installed : "agy"
}

export class AcpError extends Error {
  constructor(error) {
    super(error?.message ?? String(error))
    this.code = error?.code
    this.data = error?.data
  }
}

export async function spawnContained(spawnFn, containment, command, args, stdio) {
  await containment.waitForTeardowns()
  const child = spawnFn(command, args, { stdio, windowsHide: true, ...containment.spawnOptions() })
  try {
    await containment.contain(child)
  } catch (error) {
    void containment.confirmTeardown(child)
    containment.abandon(child)
    throw error
  }
  return child
}

export class Agy {
  #child
  #ready
  #started = 0
  #buffer = ""
  #next = 0
  #pending = new Map()
  #spawn
  #containment
  // ACP session ID -> { update(update), permission(params) => optionKind, exit() }
  listeners = new Map()

  constructor({ spawn: spawnFn = spawn, containment = runtimeContainment } = {}) {
    this.#spawn = spawnFn
    this.#containment = containment
  }

  start() {
    if (this.#ready) return this.#ready
    const starting = this.#start()
    this.#ready = starting
    starting.catch(() => {
      if (this.#ready === starting) this.#ready = undefined
      return this.stop()
    })
    return starting
  }

  async #start() {
    const child = await spawnContained(this.#spawn, this.#containment, executable(), ["acp", "--app-data-dir", APP_DATA_DIR], ["pipe", "pipe", "pipe"])
    this.#child = child
    this.#started = Date.now()
    child.stdout.setEncoding("utf8")
    child.stdout.on("data", (chunk) => this.#read(chunk))
    child.stderr.resume()
    const exited = new Promise((resolve) => child.once("exit", resolve))
    child.once("error", (error) => this.#exit(child, error))
    child.once("exit", (code) => this.#exit(child, new Error(`agy exited with code ${code}`)))
    return Promise.race([
      this.request("initialize", {
        protocolVersion: 1,
        clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
        clientInfo: { name: "oc-agy-agent", version: pkg.version },
      }),
      exited.then(() => {
        throw new Error("Install the Antigravity CLI (agy), then connect Antigravity Rust to sign in")
      }),
    ])
  }

  get running() {
    return this.#child !== undefined
  }

  get age() {
    return this.#child ? Date.now() - this.#started : 0
  }

  get account() {
    return this.#child && signedInAccount(this.#child.pid)
  }

  // A sign-in since this process started, which it would otherwise overwrite with its old account.
  get outdated() {
    return Boolean(this.#child) && signedInSince(this.#started)
  }

  request(method, params) {
    const child = this.#child
    if (!child) return Promise.reject(new Error("agy is not running"))
    const id = ++this.#next
    return new Promise((resolve, reject) => {
      this.#pending.set(id, { resolve, reject })
      child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n")
    })
  }

  notify(method, params) {
    this.#child?.stdin.write(JSON.stringify({ jsonrpc: "2.0", method, params }) + "\n")
  }

  stop(reason = "agy was stopped") {
    const starting = this.#ready
    const child = this.#child
    if (child) this.#exit(child, new Error(reason))
    if (!child) return Promise.resolve({ confirmed: true })
    const confirmed = () => this.#containment.confirmTeardown(child)
    if (!starting) return confirmed()
    return starting.catch(() => {}).then(confirmed)
  }

  #exit(child, error) {
    void this.#containment.confirmTeardown(child)
    if (this.#child !== child) return
    this.#child = undefined
    this.#ready = undefined
    this.#buffer = ""
    for (const pending of this.#pending.values()) pending.reject(error)
    this.#pending.clear()
    for (const listener of this.listeners.values()) listener.exit(error)
    this.listeners.clear()
  }

  #read(chunk) {
    this.#buffer += chunk
    while (true) {
      const end = this.#buffer.indexOf("\n")
      if (end < 0) break
      const line = this.#buffer.slice(0, end).trim()
      this.#buffer = this.#buffer.slice(end + 1)
      if (!line) continue
      let message
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }
      this.#handle(message)
    }
  }

  #handle(message) {
    if (message.method === undefined) {
      const pending = this.#pending.get(message.id)
      if (!pending) return
      this.#pending.delete(message.id)
      if (message.error) pending.reject(new AcpError(message.error))
      else pending.resolve(message.result)
      return
    }
    const listener = this.listeners.get(message.params?.sessionId)
    if (message.method === "session/update") {
      listener?.update(message.params.update)
      return
    }
    if (message.id === undefined) return
    if (message.method === "session/request_permission") {
      const kind = listener?.permission(message.params) ?? "reject_once"
      const options = message.params.options ?? []
      const option = options.find((item) => item.kind === kind)
      if (!option) {
        this.#respond(message.id, { outcome: { outcome: "cancelled" } })
        return
      }
      this.#respond(message.id, { outcome: { outcome: "selected", optionId: option.optionId } })
      return
    }
    this.#child?.stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Method not supported" } }) + "\n",
    )
  }

  #respond(id, result) {
    this.#child?.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n")
  }
}
