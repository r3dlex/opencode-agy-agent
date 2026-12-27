#!/usr/bin/env node
import readline from "node:readline"
import { spawnLeaf } from "./tree-spawn.mjs"

spawnLeaf(process.env.AGY_TREE_PID_FILE)
if (process.env.AGY_TREE_IGNORE_TERM) process.on("SIGTERM", () => {})
setInterval(() => {}, 1000)
const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line)
  if (message.method === "initialize") {
    send({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: 1, authMethods: [{ id: "oauth-personal" }] } })
  } else if (message.id !== undefined) {
    send({ jsonrpc: "2.0", id: message.id, result: {} })
  }
})
