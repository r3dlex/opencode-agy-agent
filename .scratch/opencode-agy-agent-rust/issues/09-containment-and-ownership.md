# 09: Containment and process ownership

**What to build:** Every runtime and usage child is contained before its first protocol byte and remains owned until teardown is confirmed.

**Blocked by:** 08

**Status:** in-progress

**Kind:** behavior

## Acceptance criteria

- [ ] Containment is established before the first ACP or usage-protocol byte on every supported platform.
- [ ] A containment failure refuses the spawn and never falls back to an uncontained child.
- [ ] A replacement cannot start beside a tree whose teardown is unconfirmed.
- [ ] Root-only termination is not treated as proof that the whole tree exited; platform tests cover process groups and job ownership.
