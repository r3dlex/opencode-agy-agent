# 12: Public-contract goldens

**What to build:** The approved external contracts are frozen with passing tests before any implementation moves behind them.

**Blocked by:** spec/opencode-agy-agent-rust, 01, 02, 03, 04, 05, 06, 07, 08, 09

**Status:** in-progress

**Kind:** refactor

## Acceptance criteria

- [ ] Golden coverage exists for OpenCode registration and hooks, AI SDK streaming, ACP NDJSON, both bridge transports, settings, storage rows, usage RPC, notices, containment and package contents.
- [ ] Each golden has an independent expected value and a demonstrated failing fixture when the contract changes.
- [ ] The current JavaScript implementation passes every golden before a Rust adapter is introduced.
- [ ] No host compatibility test is removed until its replacement passes.
