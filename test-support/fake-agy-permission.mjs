#!/usr/bin/env node
import readline from "node:readline"

const allowOnly = [
  { optionId: "allow-1", kind: "allow_once" },
  { optionId: "allow-2", kind: "allow_always" },
]

const requests = [
  { id: 91, sessionId: "s", toolCallId: "foreign-allow-only", options: allowOnly },
  {
    id: 92,
    sessionId: "s",
    toolCallId: "foreign-reject-exact",
    options: [
      { optionId: "allow-1", kind: "allow_once" },
      { optionId: "reject-1", kind: "reject_once" },
    ],
  },
  { id: 93, sessionId: "s", toolCallId: "own-allow-exact", options: allowOnly },
  {
    id: 94,
    sessionId: "s",
    toolCallId: "foreign-reject-prefix",
    options: [
      { optionId: "allow-1", kind: "allow_once" },
      { optionId: "reject-2", kind: "reject_always" },
    ],
  },
  { id: 95, sessionId: "orphan", toolCallId: "foreign-no-listener", options: allowOnly },
]

const send = (message) => process.stdout.write(`${JSON.stringify(message)}\n`)

for await (const line of readline.createInterface({ input: process.stdin })) {
  const message = JSON.parse(line)
  if (message.method === "initialize") {
    send({ jsonrpc: "2.0", id: message.id, result: { protocolVersion: 1, authMethods: [] } })
    for (const request of requests) {
      send({
        jsonrpc: "2.0",
        id: request.id,
        method: "session/request_permission",
        params: {
          sessionId: request.sessionId,
          toolCall: { toolCallId: request.toolCallId, title: "run_command" },
          options: request.options,
        },
      })
    }
  } else if (message.result && requests.some((request) => request.id === message.id)) {
    send({
      jsonrpc: "2.0",
      method: "session/update",
      params: {
        sessionId: "s",
        update: { sessionUpdate: "permission/result", id: message.id, result: message.result },
      },
    })
  }
}
