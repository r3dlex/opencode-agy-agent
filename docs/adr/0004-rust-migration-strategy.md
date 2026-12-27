---
Status: proposed
---

# Migrate behind frozen contracts with security fixes and crabify receipts first

The plugin must move to Rust without losing OpenCode or Open Work v2 behavior. We will keep the host-evaluated JavaScript facade, land the proven security fixes first, freeze the existing public contracts, and use crabify’s behavioral-capture and per-unit receipt process for Rust slices.

## Considered Options

- Big-bang Rust rewrite: rejected because it changes the facade, runtime and evidence model before parity is measurable.
- Compile-only native core: rejected because identical compilation does not prove identical behavior.
- Immediate all-Rust package: rejected while the hosts require JavaScript plugin loading.

## Consequences

- The current JavaScript implementation and Rust sidecar must pass the same public contract and concurrency tests.
- Open Work v2 injection, permissions and Connect use are explicit compatibility gates; Connect transport alone is insufficient.
- Crabify capabilities and rea are external dependencies. Rust tickets remain blocked until the required JavaScript pipeline and receipts exist.
- Provider and package identifiers remain stable unless a separate migration spec approves a namespace migration.
- Archgate enforces structure; runtime tests and crabify receipts enforce behavior.
