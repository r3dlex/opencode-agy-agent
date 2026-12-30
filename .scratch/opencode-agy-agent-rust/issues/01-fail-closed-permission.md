# 01: Fail-closed permission selection

**What to build:** Every ACP permission response selects only an exact authorized outcome; an allow-only option list can never satisfy a reject request.

**Blocked by:** none

**Status:** resolved

Status explanation: implementation merged on main via PR #3 (merge 2997290, fix 4f675d2, fail-closed ACP permission selection); AC coverage on main e8ac062 per the 2026-12-30 reconciliation (merge evidence in main history; main CI G2 green except the ticket-20 sign-in flake)

**Kind:** behavior

## Acceptance criteria

- [x] The public ACP wire repro that currently selects allow-1 for a foreign tool fails before the fix and passes after it.
- [x] A missing exact reject outcome produces an explicit refusal or cancelled result, never options[0] or a prefix-related allow outcome.
- [x] Existing allowed OpenCode tool flows and rejected agy built-ins keep their intended behavior.
- [x] Evidence names the red and green runs at the ACP stdio seam.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #3 (merge 2997290, fix commit 4f675d2): cancelled outcome instead of prefix/first-option fallback, red-first scenarios (exact-match, prefix-match, missing-listener, allow-only) and a recorded 57/57 green run. Re-verified read-only on main e8ac062dd32847af6ba4568817ffc5e63043ad83: test/acp-permission.test.js drives a real Agy over the stdio ACP seam against test-support/fake-agy-permission.mjs with five permission scenarios and passes in the full suite (10 consecutive green runs, 5 rounds x 2 concurrent suites, each 159/159, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 39dd4db for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
