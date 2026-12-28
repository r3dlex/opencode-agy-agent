# Workflows for r3dlex/opencode-agy-rust-agent

## Authority

Read AGENTS.md, CODING_STANDARDS.md, README.md and the relevant architecture and ADR records before changing behavior. Before claiming or implementing a Rust-effort ticket, also read .scratch/opencode-agy-agent-rust/spec.md and its issues/. The Superman block in AGENTS.md and superman.config.json govern repository workflow; code and CI win if this document drifts.

## Flows

| Work | Flow |
| --- | --- |
| Tool pins, CI, configuration or documents with no observable behavior change | Chore |
| Behavior that differs from an accepted spec or ticket | Bugfix |
| New behavior, a behavior change, or a restructuring such as the Rust migration | Change request |

The Rust migration and zero-trust runtime redesign are a larger change request. They need a spec, sliced tickets, red-green evidence at existing public seams, and exact-head review before merge. A successful compile is not feature parity.

## Local loop

1. Run superman doctor and resolve or report every provisioning failure using docs/agents/provisioning.md. Record human-only acts and exact output; never bypass them.
2. For a spec, use a spec/<slug> branch. For a ticket, run superman next and superman claim <ticket>, then use an isolated ticket/<slug>-<nn> worktree.
3. Write the failing test first at the public seam: OpenCode registration, ACP stdio, the local tool-bridge HTTP endpoint, storage rows or the usage RPC.
4. Run node --test, tsrs --noEmit -p tsconfig.json, biome lint src test and archgate check --strict. Archgate rule changes include integrated red and green fixtures through the real CLI. Rust tickets add cargo fmt --check, cargo clippy and cargo test without removing compatibility tests until their replacements pass. Ticket 17 adds crabify receipts; ticket 18 adds Open Work v2 and Connect evidence.
5. Run superman gate pre-commit on every commit through the hook, and superman gate pre-pr before a code or test PR.
6. Compose the PR with the pr skill and use superman pr open <ticket> only when the task authorizes pushing. An approver approves the exact head and merges with the command from superman merge-ready <pr>.

No --no-verify, inline suppression, gate waiver, force push, tag, publish or merge is allowed as a shortcut. A missing tool or an inapplicable gate is reported, never silently skipped.

## Zero-trust enforcement

Permission refusal, credential ownership and process containment fail closed. Diagnostic output is redacted at the write seam. CODING_STANDARDS.md holds the review rules. Archgate rules enforce module and import structure; runtime tests enforce interleaving, exactly-once delivery, permission refusal, credential-state transitions and containment. Crabify receipts prove converted behavior, and Open Work evidence proves host compatibility. Static rules do not prove runtime behavior, and no rule claims to stop malicious code already running inside the OpenCode process.

## Tracker and records

Specs and tickets are local Markdown under .scratch/<slug>/; see docs/agents/issue-tracker.md. Domain terms live in GLOSSARY.md, why decisions in docs/adr/, and enforced rules in .archgate/adrs/. See docs/agents/review-identity.md before any forge review or merge action.
