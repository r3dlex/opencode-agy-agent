# 17: Crabify JavaScript conversion pipeline

**What to build:** Crabify captures the AGI plugin's JavaScript behavior and produces an approved conversion ledger and per-unit parity receipts before Rust implementation slices proceed.

**Blocked by:** spec/opencode-agy-agent-rust, 12, 16

**Status:** blocked

**Kind:** refactor

## Verified upstream state

- Crabify spec PR #1 merged as bdb061c. The local spec/crabify-v0-superman branch is at ad27cbc, ahead 3 of origin/spec/crabify-v0.
- Upstream ticket 01 is ready once unblocked; its remaining external dependencies are CARGO_REGISTRY_TOKEN and the release environment. Tickets 02-26 remain blocked.
- Upstream ticket 19-typescript-javascript-faithful-stage.md defines the required JavaScript/TypeScript/MJS behavioral-capture stage and remains blocked by tickets 05, 06 and 10.
- The crabify checkout has concurrent uncommitted spec, Archgate, workflow, ticket and retro changes. This effort records state only and must not overwrite or claim that work.

## Acceptance criteria

- [ ] Crabify doctor proves the required Rust helper, rea with Node 22 or newer, and harness plugins are available; missing v0 capabilities keep this ticket blocked with exact upstream ticket references.
- [ ] The requirements ledger and recovered spec receive human approval before conversion starts.
- [ ] The JavaScript faithful stage uses golden I/O and the original test suite rather than a C-style mechanical translator, and covers the approved public seams and security fixes.
- [ ] Every converted unit has differential and fuzz evidence plus a receipt naming what was not tested; the unsafe ratchet applies where relevant.
- [ ] Lessons and required improvements return to crabify through its own spec and ticket flow, never through edits from this repository.
