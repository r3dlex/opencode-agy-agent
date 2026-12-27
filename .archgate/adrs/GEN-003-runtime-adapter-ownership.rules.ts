/// <reference path="../rules.d.ts" />

type NodeShape = {
  type?: string
  name?: string
  callee?: unknown
  property?: unknown
}

const SPAWN_CALLS = new Set(["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"])
const SPAWN_ADAPTERS = new Set(["src/acp.js", "src/usage.js"])
const STORAGE_WRITE = /\bstorage\??\.(?:set|remove)\s*\(/u
const STORAGE_ADAPTERS = new Set(["src/sessions.js", "src/index.js"])
const PROVIDER_ID = /export const PROVIDER_ID = (?:Provider\.ID\.make\("agy-agent"\)|"agy-agent")/u

function nodeShape(value: unknown): NodeShape | undefined {
  return typeof value === "object" && value !== null ? value as NodeShape : undefined
}

function calleeName(value: unknown): string | undefined {
  const callee = nodeShape(nodeShape(value)?.callee)
  if (callee?.type === "Identifier" && typeof callee.name === "string") return callee.name
  const property = nodeShape(callee?.property)
  if (callee?.type === "MemberExpression" && property?.type === "Identifier" && typeof property.name === "string") {
    return property.name
  }
  return undefined
}

export default {
  rules: {
    "spawn-funneled": {
      description: "JavaScript child-process calls stay in the ACP and usage runtime adapters",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!file.endsWith(".js") || SPAWN_ADAPTERS.has(file)) continue
          const tree = await ctx.ast(file, "javascript")
          for (const call of ctx.findAstNodes(tree, "CallExpression")) {
            const name = calleeName(call)
            if (name === undefined || !SPAWN_CALLS.has(name)) continue
            ctx.report.violation({
              message: "Child-process call outside the reviewed runtime adapters (GEN-003)",
              file,
              line: call.loc?.start.line,
              fix: "Move the call behind the ACP or usage adapter, or change docs/adr/0003 in a spec",
            })
          }
        }
      },
    },
    "storage-funneled": {
      description: "Persistent set and remove calls stay in the session and catalog adapters",
      async check(ctx) {
        for (const file of ctx.scopedFiles) {
          if (!file.endsWith(".js") || STORAGE_ADAPTERS.has(file)) continue
          for (const match of await ctx.grep(file, STORAGE_WRITE)) {
            ctx.report.violation({
              message: "Persistent write outside the reviewed session and catalog adapters (GEN-003)",
              file,
              line: match.line,
              fix: "Route the write through the owning adapter, or change docs/adr/0003 in a spec",
            })
          }
        }
      },
    },
    "stable-provider-identity": {
      description: "The package name remains opencode-agy-agent and the provider ID remains agy-agent",
      async check(ctx) {
        const manifest = await ctx.readJSON("package.json")
        if (manifest.name !== "opencode-agy-agent") {
          ctx.report.violation({
            message: "The package identity must remain opencode-agy-agent (GEN-003)",
            file: "package.json",
            fix: "Keep the package ID stable; change only the display name or write a migration spec",
          })
        }
        const source = await ctx.readFile("src/model.js")
        if (!PROVIDER_ID.test(source)) {
          ctx.report.violation({
            message: "The provider ID must remain agy-agent (GEN-003)",
            file: "src/model.js",
            fix: "Keep the provider ID stable; change only the display name or write a migration spec",
          })
        }
      },
    },
  },
} satisfies RuleSet
