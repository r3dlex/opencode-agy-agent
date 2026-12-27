import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))

function nativeBinary() {
  const binary = process.env.ARCHGATE_BIN
  assert.ok(binary, "ARCHGATE_BIN must name the reviewed native Archgate binary")
  return binary
}

function check(binary) {
  const result = spawnSync(binary, ["check", "--strict", "--adr", "GEN-003"], {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ARCHGATE_BIN: binary, ARCHGATE_TELEMETRY: "0" },
  })
  assert.equal(result.error, undefined)
  return result
}

function report(result) {
  return JSON.parse(result.stdout)
}

function probe(t, name, source) {
  const path = join(root, "src", name)
  writeFileSync(path, source)
  t.after(() => rmSync(path, { force: true }))
}

test("GEN-003 CLI rejects a spawn outside the runtime adapters", (t) => {
  const binary = nativeBinary()
  probe(t, "archgate-cli-red-probe.js", `import { spawn } from "node:child_process"
spawn("true", [])
`)
  const result = check(binary)
  assert.equal(result.status, 1, result.stderr)
  const output = report(result)
  assert.equal(output.pass, false)
  assert.equal(output.total, 3)
  assert.equal(output.failed, 1)
  assert.ok(output.results.some((result) => result.ruleId === "spawn-funneled" && result.status === "fail"))
})

test("GEN-003 CLI evaluates all three rules for a compliant in-scope change", (t) => {
  const binary = nativeBinary()
  probe(t, "archgate-cli-green-probe.js", `export const ARCHGATE_CLI_GREEN_PROBE = 1
`)
  const result = check(binary)
  assert.equal(result.status, 0, result.stderr)
  const output = report(result)
  assert.equal(output.pass, true)
  assert.equal(output.total, 3)
  assert.equal(output.passed, 3)
  assert.equal(output.failed, 0)
})
