import assert from "node:assert/strict"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { Agy } from "../src/acp.js"

process.env.AGY_PATH = fileURLToPath(new URL("../test-support/fake-agy-permission.mjs", import.meta.url))

test("ACP permission responses select only an exact authorized outcome", { timeout: 10_000 }, async (t) => {
  const agy = new Agy()
  t.after(() => agy.stop())
  const outcomes = new Map()
  let resolveAll
  const all = new Promise((resolve) => {
    resolveAll = resolve
  })
  agy.listeners.set("s", {
    update: (update) => {
      if (update.sessionUpdate !== "permission/result") return
      outcomes.set(update.id, update.result)
      if (outcomes.size === 5) resolveAll()
    },
    permission: (params) => (params.toolCall.toolCallId.startsWith("own") ? "allow_once" : "reject_once"),
    exit: () => resolveAll(),
  })
  await agy.start()
  await all
  assert.deepEqual(Object.fromEntries(outcomes), {
    91: { outcome: { outcome: "cancelled" } },
    92: { outcome: { outcome: "selected", optionId: "reject-1" } },
    93: { outcome: { outcome: "selected", optionId: "allow-1" } },
    94: { outcome: { outcome: "cancelled" } },
    95: { outcome: { outcome: "cancelled" } },
  })
})
