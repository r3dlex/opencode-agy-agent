# 10: Antigravity Rust identity

**What to build:** The OpenCode provider is displayed as Antigravity Rust while its provider, package and storage identifiers remain stable.

**Blocked by:** spec/opencode-agy-agent-rust

**Status:** ready-for-agent

Status explanation: André approved "Approve all and pick up" on 2 Jan 2027 (06:17 Berlin, relayed from his chat message). Ready for agent only for deterministic AC1-AC3 identity acceptance evidence; AC4 is outside AFK scope unless André separately opts in. The spec/opencode-agy-agent-rust dependency is retained and was merged in PR #1; no owner-decision hold remains in Blocked by. AC4 coexistence evidence remains conditional "when available" and opt-in per spec.md; André's general approval does not determine whether to opt in now, so that specific choice remains undecided for André. No coexistence or host-compatibility claim is made, no AC4 work is authorized without that separate opt-in, and no other provider repository may be edited. Implementation from PR #13 remains on main, and no acceptance box is checked by this status update.

**Kind:** behavior

## Acceptance criteria

- [ ] Integration, provider, usage, README and user-facing error text use the Antigravity Rust display name consistently.
- [ ] The provider ID, package ID, protocol identifiers and storage namespaces remain unchanged.
- [ ] Registration and usage tests assert both the new display name and the stable identifiers.
- [ ] When available, isolated coexistence evidence covers the existing Antigravity plugin only; no other provider repository is edited.
