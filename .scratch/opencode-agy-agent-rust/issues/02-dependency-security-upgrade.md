# 02: Tested dependency security upgrade

**What to build:** Reviewed dependency versions remove the known critical and high security exposure while preserving the plugin contract.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

## Acceptance criteria

- [ ] The lockfile installs reproducibly with lifecycle scripts disabled.
- [ ] The production audit has no critical or high findings; any remaining moderate finding has a reviewed follow-up.
- [ ] The full existing suite, typecheck and lint run against the upgraded tree without suppressions.
- [ ] No blind npm audit fix or unreviewed major upgrade is used; upstream blockers keep the ticket blocked with evidence.
- [ ] A deterministic production-advisory check runs through the Superman-supported gate or CI path and fails on new critical or high findings.
