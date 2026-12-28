// Subscription quota reader for Antigravity (`agy -p "/usage" --output-format json`),
// exposed over the generic OpenCode `provider-usage.<providerID>` RPC contract.
import { spawn } from "node:child_process"
import { executable, signedInSince, spawnContained } from "./acp.js"
import { ContainmentError, TeardownError, runtimeContainment } from "./containment.js"
import { PROVIDER_ID } from "./model.js"
import { parseUsageOutput, selectWindows } from "./usage-pure.js"

export { parseUsageOutput, selectWindows }

const PROVIDER_NAME = "Antigravity Rust"
const CACHE_TTL_MS = 60_000
const FAILURE_CACHE_TTL_MS = 5_000
const FETCH_TIMEOUT_MS = 12_000
const MAX_OUTPUT_BYTES = 1024 * 1024

export const USAGE_RPC = {
  id: `provider-usage.${PROVIDER_ID}`,
  methods: {
    read: {
      input: {
        type: "object",
        additionalProperties: false,
        properties: {
          modelId: { type: "string", maxLength: 256 },
        },
      },
      output: {
        type: "object",
        additionalProperties: false,
        required: ["providerName", "configured", "ok", "windows", "fetchedAt"],
        properties: {
          providerName: { type: "string", maxLength: 128 },
          configured: { type: "boolean" },
          ok: { type: "boolean" },
          fetchedAt: { type: "number" },
          windows: {
            type: "object",
            additionalProperties: {
              type: "object",
              additionalProperties: false,
              required: ["usedPercent", "remainingPercent", "windowSeconds", "resetAt"],
              properties: {
                usedPercent: { anyOf: [{ type: "number" }, { type: "null" }] },
                remainingPercent: { anyOf: [{ type: "number" }, { type: "null" }] },
                windowSeconds: { anyOf: [{ type: "number" }, { type: "null" }] },
                resetAt: { anyOf: [{ type: "number" }, { type: "null" }] },
                valueLabel: { type: "string", maxLength: 128 },
              },
            },
          },
        },
      },
    },
  },
  events: {},
}

/** @typedef {{ configured?: boolean, ok?: boolean, groups?: unknown[] }} UsageFetchResult */

export class Usage {
  #fetch
  #now
  #cached
  #pending
  #started

  /** @param {{ fetch?: () => UsageFetchResult | Promise<UsageFetchResult>, now?: () => number }} [options] */
  constructor({ fetch = fetchAgyUsage, now = Date.now } = {}) {
    this.#fetch = fetch
    this.#now = now
  }

  clear() {
    this.#cached = undefined
    this.#pending = undefined
  }

  /** @param {{ modelId?: string, catalog?: { id?: string, name?: string }[], signal?: AbortSignal }} [options] */
  async read({ modelId, catalog = [], signal } = {}) {
    throwIfAborted(signal)
    const snapshot = await this.#snapshot(signal)
    throwIfAborted(signal)
    if (!snapshot.ok) {
      return {
        providerName: PROVIDER_NAME,
        configured: snapshot.configured,
        ok: false,
        windows: {},
        fetchedAt: snapshot.fetchedAt,
      }
    }
    const windows = selectWindows(snapshot.groups, modelId, catalog)
    return {
      providerName: PROVIDER_NAME,
      configured: true,
      ok: Object.keys(windows).length > 0,
      windows,
      fetchedAt: snapshot.fetchedAt,
    }
  }

  async #snapshot(signal) {
    if (this.#started && signedInSince(this.#started)) this.clear()
    if (this.#cached && this.#cached.expiresAt > this.#now()) return this.#cached.snapshot
    if (!this.#pending) {
      this.#started = Date.now()
      const pending = new Promise((resolve) => resolve(this.#fetch()))
        .then(
          (result) => ({
            configured: Boolean(result?.configured),
            ok: Boolean(result?.ok),
            groups: Array.isArray(result?.groups) ? result.groups : [],
            fetchedAt: this.#now(),
          }),
          () => ({ configured: true, ok: false, groups: [], fetchedAt: this.#now() }),
        )
        .then((snapshot) => {
          if (this.#pending !== pending || signedInSince(this.#started)) return this.#snapshot()
          this.#cached = {
            snapshot,
            expiresAt: this.#now() + (snapshot.ok ? CACHE_TTL_MS : FAILURE_CACHE_TTL_MS),
          }
          return snapshot
        })
        .finally(() => {
          if (this.#pending === pending) this.#pending = undefined
        })
      this.#pending = pending
    }
    return waitFor(this.#pending, signal)
  }
}

export function fetchAgyUsage({ spawn: spawnFn = spawn, containment = runtimeContainment, command = executable(), timeoutMs = FETCH_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    let stdout = ""
    let stderr = ""
    let overflow = false
    let settled = false
    let timer
    const finish = (result) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const start = async () => {
      let child
      try {
        child = await spawnContained(spawnFn, containment, command, ["-p", "/usage", "--output-format", "json"], ["ignore", "pipe", "pipe"])
      } catch (error) {
        finish(error instanceof ContainmentError || error instanceof TeardownError ? { configured: true, ok: false, groups: [] } : { configured: false, ok: false, groups: [] })
        return
      }
      timer = setTimeout(() => {
        void containment.confirmTeardown(child)
        finish({ configured: true, ok: false, groups: [] })
      }, timeoutMs)
      timer.unref?.()
      child.stdout.setEncoding("utf8")
      child.stderr.setEncoding("utf8")
      child.stdout.on("data", (chunk) => {
        if (stdout.length + chunk.length > MAX_OUTPUT_BYTES) {
          overflow = true
          void containment.confirmTeardown(child)
          return
        }
        stdout += chunk
      })
      child.stderr.on("data", (chunk) => {
        if (stderr.length < 16_384) stderr += chunk.slice(0, 16_384 - stderr.length)
      })
      child.once("error", () => finish({ configured: false, ok: false, groups: [] }))
      child.once("close", (code) => {
        void containment.confirmTeardown(child)
        if (overflow) return finish({ configured: true, ok: false, groups: [] })
        finish(parseUsageOutput(stdout, stderr, code))
      })
    }
    void start()
  })
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw signal.reason ?? new DOMException("Aborted", "AbortError")
}

function waitFor(promise, signal) {
  if (!signal) return promise
  throwIfAborted(signal)
  let onAbort
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(signal.reason ?? new DOMException("Aborted", "AbortError"))
    signal.addEventListener("abort", onAbort, { once: true })
  })
  return Promise.race([promise, aborted]).finally(() => signal.removeEventListener("abort", onAbort))
}
