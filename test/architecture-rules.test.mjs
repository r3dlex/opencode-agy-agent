import assert from "node:assert/strict"
import test from "node:test"
import ruleSet from "../.archgate/adrs/GEN-003-runtime-adapter-ownership.rules.ts"

const spawnCall = {
  type: "CallExpression",
  callee: { type: "Identifier", name: "spawn" },
  loc: { start: { line: 7 } },
}

function context({ files = [], nodes = [], matches = [], manifest, source, violations }) {
  return {
    scopedFiles: files,
    ast: async () => ({}),
    findAstNodes: () => nodes,
    grep: async () => matches,
    readJSON: async () => manifest,
    readFile: async () => source,
    report: {
      violation: (item) => violations.push(item),
      warning: () => {},
      info: () => {},
    },
  }
}

test("spawn-funneled rejects a host-facade spawn and accepts runtime adapters", async () => {
  const violations = []
  const base = { nodes: [spawnCall], violations }
  await ruleSet.rules["spawn-funneled"].check(context({ ...base, files: ["src/index.js"] }))
  assert.equal(violations.length, 1)
  assert.equal(violations[0].line, 7)
  violations.length = 0
  await ruleSet.rules["spawn-funneled"].check(context({ ...base, files: ["src/acp.js", "src/usage.js"] }))
  assert.equal(violations.length, 0)
})

test("spawn-funneled rejects exec and execSync outside the runtime adapters", async () => {
  const violations = []
  for (const name of ["exec", "execSync"]) {
    const call = { type: "CallExpression", callee: { type: "Identifier", name }, loc: { start: { line: 7 } } }
    await ruleSet.rules["spawn-funneled"].check(context({ nodes: [call], violations, files: ["src/index.js"] }))
  }
  assert.equal(violations.length, 2)
  violations.length = 0
  for (const name of ["exec", "execSync"]) {
    const call = { type: "CallExpression", callee: { type: "Identifier", name }, loc: { start: { line: 7 } } }
    await ruleSet.rules["spawn-funneled"].check(context({ nodes: [call], violations, files: ["src/acp.js", "src/usage.js"] }))
  }
  assert.equal(violations.length, 0)
})

test("storage-funneled rejects a new write module and accepts the owning adapters", async () => {
  const violations = []
  const matches = [{ file: "src/model.js", line: 11, column: 1, content: "storage.set(key, value)" }]
  const base = { matches, violations }
  await ruleSet.rules["storage-funneled"].check(context({ ...base, files: ["src/model.js"] }))
  assert.equal(violations.length, 1)
  violations.length = 0
  await ruleSet.rules["storage-funneled"].check(context({ ...base, files: ["src/sessions.js", "src/index.js"] }))
  assert.equal(violations.length, 0)
})

test("stable-provider-identity separates display renames from identifier migrations", async () => {
  const violations = []
  const base = { violations }
  await ruleSet.rules["stable-provider-identity"].check(context({
    ...base,
    manifest: { name: "opencode-agy-agent" },
    source: 'export const PROVIDER_ID = "agy-agent"',
  }))
  assert.equal(violations.length, 0)
  await ruleSet.rules["stable-provider-identity"].check(context({
    ...base,
    manifest: { name: "another-package" },
    source: 'export const PROVIDER_ID = "another-provider"',
  }))
  assert.equal(violations.length, 2)
})

test("stable-provider-identity accepts only the agy-agent branded constructor", async () => {
  const violations = []
  const base = { violations, manifest: { name: "opencode-agy-agent" } }
  await ruleSet.rules["stable-provider-identity"].check(context({
    ...base,
    source: 'export const PROVIDER_ID = Provider.ID.make("agy-agent")',
  }))
  assert.equal(violations.length, 0)
  await ruleSet.rules["stable-provider-identity"].check(context({
    ...base,
    source: 'export const PROVIDER_ID = Provider.ID.make("another-provider")',
  }))
  assert.equal(violations.length, 1)
})
