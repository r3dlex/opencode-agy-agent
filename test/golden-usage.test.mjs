import assert from "node:assert/strict"
import test from "node:test"
import { USAGE_RPC, Usage, parseUsageOutput, selectWindows } from "../src/usage.js"

test("golden usage: RPC definition freezes id and schemas", () => {
  assert.equal(USAGE_RPC.id, "provider-usage.agy-agent")
  assert.deepEqual(USAGE_RPC.events, {})
  const read = USAGE_RPC.methods.read
  assert.deepEqual(read.input, { type: "object", additionalProperties: false, properties: { modelId: { type: "string", maxLength: 256 } } })
  assert.equal(read.output.type, "object")
  assert.equal(read.output.additionalProperties, false)
  assert.deepEqual(read.output.required, ["providerName", "configured", "ok", "windows", "fetchedAt"])
  assert.deepEqual(Object.keys(read.output.properties).sort(), ["configured", "fetchedAt", "ok", "providerName", "windows"])
  assert.deepEqual(read.output.properties.providerName, { type: "string", maxLength: 128 })
  assert.deepEqual(read.output.properties.configured, { type: "boolean" })
  assert.deepEqual(read.output.properties.ok, { type: "boolean" })
  assert.deepEqual(read.output.properties.fetchedAt, { type: "number" })
  const window = read.output.properties.windows
  assert.equal(window.type, "object")
  const item = window.additionalProperties
  assert.equal(item.type, "object")
  assert.equal(item.additionalProperties, false)
  assert.deepEqual(item.required, ["usedPercent", "remainingPercent", "windowSeconds", "resetAt"])
  for (const key of ["usedPercent", "remainingPercent", "windowSeconds", "resetAt"]) {
    assert.deepEqual(item.properties[key], { anyOf: [{ type: "number" }, { type: "null" }] })
  }
  assert.deepEqual(item.properties.valueLabel, { type: "string", maxLength: 128 })
})

test("golden usage: read envelope with mapped windows", async () => {
  const usage = new Usage({
    now: () => 1700000000000,
    fetch: () => ({
      configured: true,
      ok: true,
      groups: [
        {
          name: "Gemini",
          buckets: [
            { window: "5h", remaining_fraction: 0.5, reset_time: "2026-12-01T00:00:00Z" },
            { window: "weekly", remaining_fraction: 0.9764 },
          ],
        },
      ],
    }),
  })
  assert.deepEqual(await usage.read({ modelId: "gemini-4-neon" }), {
    providerName: "Antigravity Rust",
    configured: true,
    ok: true,
    windows: {
      "5h": { usedPercent: 50, remainingPercent: 50, windowSeconds: 18000, resetAt: 1796083200000 },
      weekly: { usedPercent: 2.36, remainingPercent: 97.64, windowSeconds: 604800, resetAt: null },
    },
    fetchedAt: 1700000000000,
  })
})

test("golden usage: failed read envelope", async () => {
  const usage = new Usage({ now: () => 42, fetch: () => ({ configured: false, ok: false }) })
  assert.deepEqual(await usage.read(), { providerName: "Antigravity Rust", configured: false, ok: false, windows: {}, fetchedAt: 42 })
})

test("golden usage: parseUsageOutput classifications", () => {
  const groups = [{ name: "Gemini", buckets: [{ window: "5h", remaining_fraction: 0.5 }] }]
  const success = JSON.stringify({ status: "SUCCESS", command: { data: { groups } } })
  assert.deepEqual(parseUsageOutput(success, "", 0), { configured: true, ok: true, groups })
  assert.deepEqual(parseUsageOutput("", "You are not logged into Antigravity.", 1), { configured: false, ok: false, groups: [] })
  assert.deepEqual(parseUsageOutput("not json", "temporary failure", 1), { configured: true, ok: false, groups: [] })
  assert.deepEqual(parseUsageOutput(success, "", 1), { configured: true, ok: false, groups: [] })
})

test("golden usage: window seconds, clamping, rounding and scoping", () => {
  const groups = [
    {
      name: "Gemini Models",
      buckets: [
        { window: "daily", remaining_fraction: 1.5 },
        { window: "monthly", remaining_fraction: -0.2 },
        { window: "7d", remaining_fraction: 0.25 },
        { window: "yearly", remaining_fraction: 0.5 },
      ],
    },
    { name: "Claude and GPT models", buckets: [{ window: "5h", remaining_fraction: 0.9 }] },
  ]
  assert.deepEqual(selectWindows(groups, undefined, []), {
    "daily:Gemini Models": { usedPercent: 0, remainingPercent: 100, windowSeconds: 86400, resetAt: null },
    "monthly:Gemini Models": { usedPercent: 100, remainingPercent: 0, windowSeconds: 2592000, resetAt: null },
    "7d:Gemini Models": { usedPercent: 75, remainingPercent: 25, windowSeconds: 604800, resetAt: null },
    "yearly:Gemini Models": { usedPercent: 50, remainingPercent: 50, windowSeconds: null, resetAt: null },
    "5h:Claude and GPT models": { usedPercent: 10, remainingPercent: 90, windowSeconds: 18000, resetAt: null },
  })
  assert.deepEqual(Object.keys(selectWindows([groups[0]], undefined, [])), ["daily", "7d", "monthly", "yearly"])
  assert.deepEqual(Object.keys(selectWindows(groups, "gemini-4-neon", [])), ["daily", "7d", "monthly", "yearly"])
  const thirdParty = selectWindows(groups, "claude-opus-5-5-high", [])
  assert.deepEqual(Object.keys(thirdParty), ["5h"])
  assert.equal(thirdParty["5h"].remainingPercent, 90)
})
