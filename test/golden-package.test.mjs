import assert from "node:assert/strict"
import fs from "node:fs"
import test from "node:test"
import pkg from "../package.json" with { type: "json" }

test("golden package: manifest fields", () => {
  assert.equal(pkg.name, "opencode-agy-agent")
  assert.equal(pkg.version, "0.1.17")
  assert.equal(pkg.type, "module")
  assert.equal(pkg.license, "MIT")
  assert.deepEqual(pkg.exports, { ".": "./src/index.js", "./model": "./src/model.js" })
  assert.deepEqual(pkg.files, ["src"])
  assert.deepEqual(pkg.dependencies, { "@opencode/plugin": "^2.6.7" })
})

test("golden package: shipped source files and export targets", () => {
  const root = new URL("../", import.meta.url)
  assert.deepEqual(fs.readdirSync(new URL("src/", root)).sort(), [
    "acp.js",
    "bridge.js",
    "containment.js",
    "history.js",
    "index.js",
    "login.js",
    "model.js",
    "sessions.js",
    "usage-pure.js",
    "usage.js",
  ])
  for (const target of Object.values(pkg.exports)) {
    assert.equal(fs.existsSync(new URL(target, root)), true, target)
  }
})
