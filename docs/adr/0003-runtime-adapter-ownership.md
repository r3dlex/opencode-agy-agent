---
Status: proposed
---

# Runtime adapters own process, persistence and provider identity

The plugin crosses process, storage and identity seams in several modules. This decision concentrates those crossings in explicit runtime adapters so later agents can change behavior without silently creating new unreviewed trust seams.

## Considered Options

- Prose-only architecture guidance: rejected because it does not fail when an agent adds a spawn, storage write or identity change in the wrong module.
- A universal ban on child processes and persistent writes: rejected because the ACP, usage, session and catalog adapters legitimately own those operations.

## Consequences

- New JavaScript spawn sites and persistent writes must be introduced through the reviewed adapters or through a spec that changes this decision.
- The provider display name can change without migrating the provider ID, package ID or storage namespace.
- Archgate proves structure only. Permission refusal, redaction coverage, concurrency and containment still require their runtime regression tickets.
