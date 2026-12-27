# Glossary

This repository uses the terms below in code, tests, tickets and reviews.

## Runtime

- **OpenCode**: the host application that loads the provider plugin and owns its sessions, permissions and user interface.
- **Antigravity runtime**: Google's unmodified `agy` CLI, which owns the agent loop, conversation, sign-in and token refresh.
- **ACP**: the Agent Client Protocol spoken between the provider plugin and each `agy acp` child over stdio.
- **Provider plugin**: the OpenCode integration package that registers the provider and adapts models, hooks, storage and tools to the Antigravity runtime.
- **Session runtime**: the module that owns one OpenCode session's ACP conversation, tool bridge and child process.
- **Runtime generation**: the plugin reload generation that owns the shared session runtime; a stale generation must not close its active successor.

## Trust and state

- **Runtime trust seam**: a crossing where identity, permission or state must be revalidated, including host to plugin, plugin to Antigravity runtime, plugin to OpenCode tools and processes to shared storage.
- **Credential ownership**: the exclusive control of Google sign-in and tokens by the Antigravity runtime; the plugin never reads, stores or forwards them.
- **Session ownership**: the exclusive right of one process and runtime generation to advance a session, transferred only through an atomic recorded transition.
- **Tool permission relay**: the path that asks OpenCode to approve or refuse an Antigravity runtime operation; it never silently grants permission.
- **Diagnostic redaction**: the mandatory encode step that removes credentials, message bodies and personal data before any diagnostic record is written.
