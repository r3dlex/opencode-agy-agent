# 09: Containment and process ownership

**What to build:** Every runtime and usage child is contained before its first protocol byte and remains owned until teardown is confirmed.

**Blocked by:** 08

**Status:** resolved

Status explanation: implementation merged on main via PR #12 (merge 49d7669, fix 5378134, containment before the first protocol byte); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [x] Containment is established before the first ACP or usage-protocol byte on every supported platform.
- [x] A containment failure refuses the spawn and never falls back to an uncontained child.
- [x] A replacement cannot start beside a tree whose teardown is unconfirmed.
- [x] Root-only termination is not treated as proof that the whole tree exited; platform tests cover process groups and job ownership.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #12 (merge 49d7669, fix commit 5378134): new src/containment.js establishes containment at spawn (darwin/linux process group, win32 job ownership, fail-closed refusal elsewhere) verified before any protocol byte, and spawnContained waits for confirmed teardown before spawning a replacement; the commit records t09-red.log (11 new tests failing before the fix) and a 96/96 green run. Re-verified on main e8ac062: test/containment.test.mjs, test/acp-containment.test.mjs and test/usage-containment.test.mjs pass 21/21 and in the full suite (10 consecutive green runs, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 1cf19b1 for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
