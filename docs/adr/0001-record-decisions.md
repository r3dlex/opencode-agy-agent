---
Status: accepted
---

# Repository decisions live in docs/adr; a checkable rule becomes an Archgate ADR

This repository records a decision as a short "why" ADR under `docs/adr/`: the context, the decision, the options that were considered and the consequences. A decision that can be checked mechanically also gets an Archgate ADR with a companion `.rules.ts` file under `.archgate/adrs/`, and `archgate check --strict` enforces it on every commit and in CI.

The two tiers are linked: the first body line of every Archgate ADR is `Source: docs/adr/NNNN-slug.md`, and the meta-rule GEN-001 fails when that line is missing, malformed or points to a file that does not exist. A decision that cannot be checked mechanically stays only in `docs/adr/`, and its Consequences say that it is not enforceable.

## Considered Options

- Archgate ADRs only: rejected, they cannot hold a rationale that no rule can check.
- `docs/adr/` only with prose enforcement: rejected. The previous scaffold in this repository documented its rules in `AGENTS.md` and `.rules.ts` and enforced only the structure of the rule file, so its load-bearing rules were never checked.

## Consequences

- Both tiers are protected paths and change only in `spec/<slug>` branches.
- A rule without a why-ADR fails the commit; a why-ADR without a rule is allowed.
