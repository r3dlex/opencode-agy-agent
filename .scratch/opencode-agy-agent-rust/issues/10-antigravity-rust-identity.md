# 10: Antigravity Rust identity

**What to build:** The OpenCode provider is displayed as Antigravity Rust while its provider, package and storage identifiers remain stable.

**Blocked by:** spec/opencode-agy-agent-rust

**Status:** blocked

Status explanation: implementation merged on main via PR #13 (merge 9c1439e, fix b211bc5, Antigravity Rust display name with stable provider/package identifiers); AC4 (coexistence evidence) is an owner opt-in per spec.md lines 42 and 68 and remains parked — set to blocked so no agent records an acceptance. Owner decision pending

**Kind:** behavior

## Acceptance criteria

- [ ] Integration, provider, usage, README and user-facing error text use the Antigravity Rust display name consistently.
- [ ] The provider ID, package ID, protocol identifiers and storage namespaces remain unchanged.
- [ ] Registration and usage tests assert both the new display name and the stable identifiers.
- [ ] When available, isolated coexistence evidence covers the existing Antigravity plugin only; no other provider repository is edited.
