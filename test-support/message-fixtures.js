export const user = (text) => ({ role: "user", content: [{ type: "text", text }] })
export const toolResult = (id, name, value) => ({
  role: "tool",
  content: [{ type: "tool-result", toolCallId: id, toolName: name, output: { type: "text", value } }],
})
