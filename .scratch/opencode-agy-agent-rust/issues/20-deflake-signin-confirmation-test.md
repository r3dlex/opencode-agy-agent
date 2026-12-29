# 20: Deflake the sign-in confirmation test

**What to build:** The browser sign-in confirmation test stops failing intermittently on filesystems with coarse mtime granularity. The second-half fake agy sets the acp-login-2.log mtime explicitly into the near future after writing it, so the signedInSince mtimeMs > started check no longer depends on the filesystem's timestamp resolution. The test keeps its meaning: a log written after sign-in started counts as confirmation, and a log written before sign-in started does not. src/** does not change; the strict > in signedInSince is intentional production semantics.

**Blocked by:** none

**Status:** in-progress

**Kind:** behavior

## Acceptance criteria

- [ ] Red regression test: test/account.test.js:154 "browser sign-in uses ACP and only signals a connection after agy confirms it" passes on every run. It fails intermittently today on the linux-x64 CI runner because signIn captures started = Date.now() just before agy.request("authenticate"), the fake agy writes acp-login-2.log inside that request, and signedInSince requires fs.statSync(file).mtimeMs > started strictly; on filesystems with coarse mtime granularity the write can land in the same millisecond as started, so mtimeMs == started and the strict > fails (PR #28 CI run 52273427311 job 161655757465, linux-x64).
- [ ] The test does not depend on filesystem mtime granularity: the fake agy sets the log file's mtime explicitly with fs.utimesSync after writing it, so the confirmation check passes on any filesystem.
- [ ] Stability bar: the full suite (node --test --test-reporter=tap --test-timeout=30000, raw TAP logs) passes 5 consecutive runs; tsrs --noEmit, biome lint src test, jscpd with zero clones at 50 tokens, archgate check --strict and superman gate pre-commit all pass.