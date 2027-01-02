# 02: Tested dependency security upgrade

**What to build:** Reviewed dependency versions remove the known critical and high security exposure while preserving the plugin contract.

**Blocked by:** none

**Status:** ready-for-agent

Status explanation: André approved "Approve all and pick up" on 2 Jan 2027 (06:17 Berlin, relayed from his chat message). Ready for agent. The earlier 30 Dec 2026 scoped-tar ruling remains in force: tar >=8.0.2 outside the node-gyp and pacote paths, tar 7 retained on those paths, and no Trivy ignore or exclusion files. André's pickup decision assigns advancement of existing PR #39 rather than a new ticket branch or duplicate claim while it remains open; the remaining tar/ws residuals, unmet production-audit criterion, red G11, and absence of candidate-gate CI execution stay recorded and are not claimed green; all acceptance boxes remain unchecked and no merge is authorized. The pre-existing remote ref ticket/opencode-agy-agent-rust-02 at fd0f2a239dee3719f3db87454d496dadc3e555e9 is not used; its retirement or reconciliation remains an owner action. No owner-decision hold remains in Blocked by (none), and no acceptance box is checked by this status update.

**Kind:** behavior

## Acceptance criteria

- [ ] The lockfile installs reproducibly with lifecycle scripts disabled.
- [ ] The production audit has no critical or high findings; any remaining moderate finding has a reviewed follow-up.
- [ ] The full existing suite, typecheck and lint run against the upgraded tree without suppressions.
- [ ] No blind npm audit fix or unreviewed major upgrade is used; upstream blockers keep the ticket blocked with evidence.
- [ ] A deterministic production-advisory check runs through the Superman-supported gate or CI path and fails on new critical or high findings.
