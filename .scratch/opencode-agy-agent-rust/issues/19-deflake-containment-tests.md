# 19: Deflake the real-process containment tests

**What to build:** The real-process containment tests stop failing intermittently under full-suite parallel load. The test helpers treat zombie processes and zombie-only process groups as gone, the pid file is read only once its JSON is complete, and the real-process containment instances inject a kill that reports a group with no live member as gone. The tests keep their meaning: a root-only kill is not tree exit, group teardown reaps the whole tree, and SIGTERM to SIGKILL escalation is still proven against real processes. src/** does not change.

**Blocked by:** none

**Status:** resolved

Status explanation: implementation merged on main via PR #19 (merge a00e146, fix 16287a6, real-process containment deflake); AC coverage verified on main e8ac062 in the 2026-12-30 reconciliation (named containment tests 21/21; 5 consecutive loaded full-suite rounds each 159/159, logs t19-verify-20261230/)

**Kind:** behavior

## Acceptance criteria

- [x] Red regression test: test/containment.test.mjs:158 "a root-only kill leaves the tree alive; group teardown reaps it" passes on every run. It fails intermittently today because waitForGone polls process.kill(pid, 0), which succeeds while the fixture root is an unreaped zombie.
- [x] Red regression test: test/containment.test.mjs:171 "confirmTeardown escalates to SIGKILL when the tree ignores SIGTERM" passes on every run. It fails intermittently today at the result.confirmed assertion because on Darwin kill(-pgid, ...) returns EPERM while every group member is a zombie, aliveRecord rethrows non-ESRCH errors, and runTeardown returns confirmed: false.
- [x] The one-off "kill EPERM" teardown failures in the same area (TeardownError from waitForTeardowns, e.g. test/acp-containment.test.mjs:212 "a fresh runtime cannot start beside another runtime's unconfirmed teardown") no longer occur under the same load.
- [x] The pid-file read race is closed: waitForFile no longer returns while the fixture's write is still in flight, so readPids never parses partial JSON.
- [x] Stability bar: the named tests and the full suite (node --test --test-reporter=tap --test-timeout=30000, raw TAP logs) pass 5 consecutive runs under parallel load, and the containment test files pass concurrently with the rest of the suite; tsrs --noEmit, biome lint src test, jscpd with zero clones at 50 tokens, archgate check --strict and superman gate pre-commit all pass.

## Reconciliation evidence

PR #19 merged at a00e146596d5b241c263fc0838c6b47cf3bd2724 (head 06b2bfef182357aef2a3b6c17aa867468855b53c, 2026-12-27), fix commit 16287a624a6c7e6d542d35a08584c99279086fda; the ticket file was not updated at merge time. Independent re-verification on main e8ac062dd32847af6ba4568817ffc5e63043ad83 (2026-12-30), in an isolated worktree whose only diff from main is docs/agents/provisioning.md: the named containment files pass 21/21; the full suite (node --test --test-reporter=tap --test-timeout=30000, raw TAP logs) passed 5 consecutive rounds with 2 concurrent suites per round, each 159 tests / 159 pass / 0 fail with zero not-ok lines, exit 0 (logs t19-verify-20261230/round-1..5-a|b.log); tsrs --noEmit exit 0; biome lint src test exit 0 (pre-existing warnings and infos only); jscpd 0 clones at 50 tokens exit 0; archgate check --strict exit 0 (on a clean tree it evaluates changes against origin/main, so the non-vacuous run over the implementing head's changed files is the one recorded in 16287a6); superman gate pre-commit passed on the implementing commits per 16287a6 and on this reconciliation commit through the hook. The implementing head's red evidence (6/6 failures on unmodified main) and green evidence (5 consecutive loaded runs) are recorded in 16287a6. Residual out of the named tests' scope: extreme-load scaffolding races in adjacent usage/acp real-tree tests, documented in 16287a6 for a follow-up.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 14f5c03 for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok). Toolchain gate runs (tsrs, biome, jscpd, archgate, superman gate) are as recorded in main-history fix commit 16287a6 and were not re-executed in this session.
