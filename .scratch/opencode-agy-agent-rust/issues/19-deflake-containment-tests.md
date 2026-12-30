# 19: Deflake the real-process containment tests

**What to build:** The real-process containment tests stop failing intermittently under full-suite parallel load. The test helpers treat zombie processes and zombie-only process groups as gone, the pid file is read only once its JSON is complete, and the real-process containment instances inject a kill that reports a group with no live member as gone. The tests keep their meaning: a root-only kill is not tree exit, group teardown reaps the whole tree, and SIGTERM to SIGKILL escalation is still proven against real processes. src/** does not change.

**Blocked by:** none

**Status:** resolved

Status explanation: implementation merged on main via PR #19 (merge a00e146, fix 16287a6, real-process containment deflake); AC coverage verified on main e8ac062 in the 2026-12-30 reconciliation (named containment tests 21/21; 5 consecutive loaded full-suite rounds each 159/159, logs t19-verify-20261230/)

**Kind:** behavior

## Acceptance criteria

- [ ] Red regression test: test/containment.test.mjs:158 "a root-only kill leaves the tree alive; group teardown reaps it" passes on every run. It fails intermittently today because waitForGone polls process.kill(pid, 0), which succeeds while the fixture root is an unreaped zombie.
- [ ] Red regression test: test/containment.test.mjs:171 "confirmTeardown escalates to SIGKILL when the tree ignores SIGTERM" passes on every run. It fails intermittently today at the result.confirmed assertion because on Darwin kill(-pgid, ...) returns EPERM while every group member is a zombie, aliveRecord rethrows non-ESRCH errors, and runTeardown returns confirmed: false.
- [ ] The one-off "kill EPERM" teardown failures in the same area (TeardownError from waitForTeardowns, e.g. test/acp-containment.test.mjs:212 "a fresh runtime cannot start beside another runtime's unconfirmed teardown") no longer occur under the same load.
- [ ] The pid-file read race is closed: waitForFile no longer returns while the fixture's write is still in flight, so readPids never parses partial JSON.
- [ ] Stability bar: the named tests and the full suite (node --test --test-reporter=tap --test-timeout=30000, raw TAP logs) pass 5 consecutive runs under parallel load, and the containment test files pass concurrently with the rest of the suite; tsrs --noEmit, biome lint src test, jscpd with zero clones at 50 tokens, archgate check --strict and superman gate pre-commit all pass.
