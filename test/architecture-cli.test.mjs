import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))

function nativeBinary() {
  const binary = process.env.ARCHGATE_BIN
  assert.ok(binary, "ARCHGATE_BIN must name the reviewed native Archgate binary")
  return binary
}

function isolatedRoot(t) {
  const dir = mkdtempSync(join(tmpdir(), "archgate-cli-"))
  for (const entry of [".archgate", "src", "docs", ".github", "package.json"]) {
    cpSync(join(root, entry), join(dir, entry), { recursive: true })
  }
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

function check(binary, cwd, adr) {
  const result = spawnSync(binary, ["check", "--strict", "--adr", adr, "--output", "json"], {
    cwd,
    encoding: "utf8",
    env: { ...process.env, ARCHGATE_BIN: binary, ARCHGATE_TELEMETRY: "0" },
  })
  assert.equal(result.error, undefined)
  return result
}

function report(result) {
  return JSON.parse(result.stdout)
}

function probe(dir, name, source) {
  writeFileSync(join(dir, "src", name), source)
}

function probeFile(dir, rel, content) {
  writeFileSync(join(dir, rel), content)
}

function expectRuleFailure(result, ruleId, total) {
  assert.equal(result.status, 1, result.stderr)
  const output = report(result)
  assert.equal(output.pass, false)
  assert.equal(output.total, total)
  assert.equal(output.failed, 1)
  assert.ok(output.results.some((entry) => entry.ruleId === ruleId && entry.status === "fail"))
}

function expectRulePass(result, total) {
  assert.equal(result.status, 0, result.stderr)
  const output = report(result)
  assert.equal(output.pass, true)
  assert.equal(output.total, total)
  assert.equal(output.passed, total)
  assert.equal(output.failed, 0)
}

const SPAWN_PROBES = {
  spawn: 'import { spawn } from "node:child_process"\nspawn("true", [])\n',
  spawnSync: 'import { spawnSync } from "node:child_process"\nspawnSync("true", [])\n',
  exec: 'import { exec } from "node:child_process"\nexec("true")\n',
  execSync: 'import { execSync } from "node:child_process"\nexecSync("true")\n',
  execFile: 'import { execFile } from "node:child_process"\nexecFile("true", [])\n',
  execFileSync: 'import { execFileSync } from "node:child_process"\nexecFileSync("true", [])\n',
  fork: 'import { fork } from "node:child_process"\nfork("child.js")\n',
}

for (const [call, source] of Object.entries(SPAWN_PROBES)) {
  test("GEN-003 CLI rejects " + call + " outside the runtime adapters", (t) => {
    const binary = nativeBinary()
    const dir = isolatedRoot(t)
    probe(dir, "archgate-cli-red-" + call + ".js", source)
    const result = check(binary, dir, "GEN-003")
    expectRuleFailure(result, "spawn-funneled", 3)
  })
}

test("GEN-003 CLI rejects a persistent write outside the session and catalog adapters", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probe(dir, "archgate-cli-red-storage.js", 'storage.set("k", "v")\n')
  const result = check(binary, dir, "GEN-003")
  expectRuleFailure(result, "storage-funneled", 3)
})

test("GEN-003 CLI rejects a renamed package", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"))
  manifest.name = "another-package"
  probeFile(dir, "package.json", JSON.stringify(manifest, null, 2) + "\n")
  const result = check(binary, dir, "GEN-003")
  expectRuleFailure(result, "stable-provider-identity", 3)
})

test("GEN-003 CLI rejects a migrated provider id", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probeFile(dir, "src/model.js", 'export const PROVIDER_ID = "another-provider"\n')
  const result = check(binary, dir, "GEN-003")
  expectRuleFailure(result, "stable-provider-identity", 3)
})

test("GEN-003 CLI evaluates all three rules for a compliant in-scope change", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probe(dir, "archgate-cli-green-probe.js", "export const ARCHGATE_CLI_GREEN_PROBE = 1\n")
  const result = check(binary, dir, "GEN-003")
  expectRulePass(result, 3)
})

const DANGLING_SOURCE_ADR = 
  "---\n" +
  "id: GEN-901\n" +
  "title: Probe ADR with a dangling source link\n" +
  "domain: general\n" +
  "rules: false\n" +
  "files: [\".archgate/adrs/*.md\"]\n" +
  "---\n" +
  "\n" +
  "Source: docs/adr/9999-does-not-exist.md\n"

const MISSING_SOURCE_ADR = 
  "---\n" +
  "id: GEN-902\n" +
  "title: Probe ADR without a source line\n" +
  "domain: general\n" +
  "rules: false\n" +
  "files: [\".archgate/adrs/*.md\"]\n" +
  "---\n" +
  "\n" +
  "This body deliberately omits the Source line.\n"

test("GEN-001 CLI rejects an ADR whose source link dangles", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probeFile(dir, ".archgate/adrs/GEN-901-dangling-source.md", DANGLING_SOURCE_ADR)
  const result = check(binary, dir, "GEN-001")
  expectRuleFailure(result, "source-link", 1)
})

test("GEN-001 CLI rejects an ADR without a source line", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probeFile(dir, ".archgate/adrs/GEN-902-missing-source.md", MISSING_SOURCE_ADR)
  const result = check(binary, dir, "GEN-001")
  expectRuleFailure(result, "source-link", 1)
})

test("GEN-001 CLI accepts the reviewed ADRs with existing source links", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  const result = check(binary, dir, "GEN-001")
  expectRulePass(result, 1)
})

const DIRECT_RUNNER_WORKFLOW = 
  "name: probe-direct-runner\n" +
  "on: pull_request\n" +
  "jobs:\n" +
  "  gates:\n" +
  "    runs-on: ubuntu-latest\n" +
  "    steps:\n" +
  "      - run: exec superman gate ci\n" +
  "      - run: pnpm test\n"

const AFFECTED_NIGHTLY_WORKFLOW = 
  "name: probe-affected-nightly\n" +
  "on: pull_request\n" +
  "jobs:\n" +
  "  nightly:\n" +
  "    runs-on: ubuntu-latest\n" +
  "    steps:\n" +
  "      - run: exec superman gate nightly --affected\n"

test("GEN-002 CLI rejects a direct test runner beside the gate", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probeFile(dir, ".github/workflows/probe-direct-runner.yml", DIRECT_RUNNER_WORKFLOW)
  const result = check(binary, dir, "GEN-002")
  expectRuleFailure(result, "tests-only-through-superman", 2)
})

test("GEN-002 CLI rejects an affected nightly gate", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  probeFile(dir, ".github/workflows/probe-affected-nightly.yml", AFFECTED_NIGHTLY_WORKFLOW)
  const result = check(binary, dir, "GEN-002")
  expectRuleFailure(result, "nightly-full-run", 2)
})

test("GEN-002 CLI accepts the reviewed workflow", (t) => {
  const binary = nativeBinary()
  const dir = isolatedRoot(t)
  const result = check(binary, dir, "GEN-002")
  expectRulePass(result, 2)
})
