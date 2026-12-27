# 15: Rust containment and native bridge

**What to build:** Rust owns platform containment and the native bridge transports without weakening their wire or ownership contracts.

**Blocked by:** 14

**Status:** blocked

**Kind:** refactor

## Acceptance criteria

- [ ] Containment precedes the first protocol byte and failed assignment refuses spawn on every supported platform.
- [ ] Both bridge protocols remain byte-compatible and use per-session credentials outside argv, URLs and logs.
- [ ] Teardown is confirmed before replacement and stale generations cannot signal a successor.
- [ ] Platform-specific tests run on macOS, Linux and Windows rather than being inferred from another platform.
