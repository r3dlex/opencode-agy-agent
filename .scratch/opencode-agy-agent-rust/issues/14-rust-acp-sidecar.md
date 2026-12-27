# 14: Rust ACP and session sidecar

**What to build:** A Rust sidecar owns ACP transport and session state while the thin host facade preserves OpenCode loading.

**Blocked by:** 13

**Status:** blocked

**Kind:** refactor

## Acceptance criteria

- [ ] The scripted ACP peer and the same-session, late-call, recovery and generation tests pass against the sidecar.
- [ ] The local sidecar transport authenticates its peer and keeps tokens out of argv and diagnostic records.
- [ ] Storage transitions preserve checkpoint monotonicity and documented cross-process limits.
- [ ] The host compatibility suite remains green throughout the adapter change.
