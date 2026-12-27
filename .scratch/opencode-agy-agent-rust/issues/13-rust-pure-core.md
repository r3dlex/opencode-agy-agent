# 13: Rust pure core

**What to build:** Portable conversion, history, usage and redaction behavior moves into a Rust core behind the existing facade.

**Blocked by:** 12, 17, 18

**Status:** blocked

**Kind:** refactor

## Acceptance criteria

- [ ] The same public contract tests pass against the JavaScript and Rust implementations.
- [ ] The core has no host-facade imports and keeps credentials and message bodies out of diagnostics and storage.
- [ ] cargo fmt --check, cargo clippy and cargo test pass alongside the existing host suite.
- [ ] Any behavior difference is fixed or returned to the spec before the slice merges.
