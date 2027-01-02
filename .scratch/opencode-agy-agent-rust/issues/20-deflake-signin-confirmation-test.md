# 20: Deflake the sign-in confirmation test

**What to build:** The browser sign-in confirmation test stops failing intermittently on filesystems with coarse mtime granularity. The second-half fake agy sets the acp-login-2.log mtime explicitly into the near future after writing it, so the signedInSince mtimeMs > started check no longer depends on the filesystem's timestamp resolution. The test keeps its meaning: a log written after sign-in started counts as confirmation, and a log written before sign-in started does not. src/** does not change; the strict > in signedInSince is intentional production semantics.

**Blocked by:** none

**Status:** blocked

Status explanation: filed via PR #29 (afae448); fix in open PR #30 (live head d3325a64ccbff34dd8f1c50830a7d50bb66cfacf). Historical self-hosted linux-x64 verification at head 9fda2a2 2026-12-30 (fixed head 10/10 account runs + 5/5 full suites green; unfixed main control reproduced the flake 1/3; evidence recorded on the local status-sweep branch commit ecce0ca) is not proof for the live head. Separate local evidence at d3325a6 is recorded in PR #30 comment 8298703448 (five 160/160 full-suite runs plus targeted static checks) and is not independent gate proof; Superman pre-commit was unavailable in that fallback session and CI remains provisioning-blocked. Remaining step is the owner merge of PR #30, with CI legs also blocked by parked G9/G11. Owner merge action pending

**Kind:** behavior

## Acceptance criteria

- [ ] Red regression test: test/account.test.js:154 "browser sign-in uses ACP and only signals a connection after agy confirms it" passes on every run. It fails intermittently today on the linux-x64 CI runner because signIn captures started = Date.now() just before agy.request("authenticate"), the fake agy writes acp-login-2.log inside that request, and signedInSince requires fs.statSync(file).mtimeMs > started strictly; on filesystems with coarse mtime granularity the write can land in the same millisecond as started, so mtimeMs == started and the strict > fails (PR #28 CI run 52273427311 job 161655757465, linux-x64).
- [ ] The test does not depend on filesystem mtime granularity: the fake agy sets the log file's mtime explicitly with fs.utimesSync after writing it, so the confirmation check passes on any filesystem.
- [ ] Stability bar: the full suite (node --test --test-reporter=tap --test-timeout=30000, raw TAP logs) passes 5 consecutive runs; tsrs --noEmit, biome lint src test, jscpd with zero clones at 50 tokens, archgate check --strict and superman gate pre-commit all pass.