# 08: Runtime-generation drain

**What to build:** Plugin reloads and account or quota process swaps drain old generations without closing their successors or leaking processes.

**Blocked by:** 07

**Status:** resolved

Status explanation: implementation merged on main via PR #11 (merge 39702c8, fix 6d4633d, runtime-generation drain); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [x] A provider request during the unload grace window is cleanly refused or cancels the pending close; it never runs on a runtime scheduled to close.
- [x] A swapped old process and its bridge resources stop within a bounded time even when an entry is live but idle.
- [x] A stale finalizer cannot remove or close a newer runtime generation.
- [x] Reload and process-swap regressions fail on the old lifecycle and pass on the fix.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #11 (merge 39702c8, fix commit 6d4633d): doStream refuses while a close is pending, the unload timer reschedules while busy and re-setup cancels the close, and the retire drain bounds the old process, with red evidence on the old lifecycle (75 tests, 3 named failures) and a recorded 75/75 green run. Re-verified on main e8ac062dd32847af6ba4568817ffc5e63043ad83: tests 'a provider request during the unload grace window is refused and never runs on the closing runtime', 'a re-setup inside the grace window cancels the close and requests run again', 'upgrading routes new requests to new code while the old process drains' and 'a stale unload finalizer cannot close or remove a newer runtime generation' pass in the full suite (10 consecutive green runs, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 1693344 for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
