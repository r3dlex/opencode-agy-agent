# 06: Late bridge settlement

**What to build:** Every local bridge call settles or refuses within a bounded time, including calls arriving after a quiet-window finish.

**Blocked by:** 05

**Status:** resolved

Status explanation: implementation merged on main via PR #9 (merge caa6eb0, fix e7f5e09, bounded late bridge settlement); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [x] A tool call posted after the step returned cannot leave the HTTP request and agy waiting until the agy timeout.
- [x] Cancellation, process exit and runtime close settle every outstanding call with the intended result.
- [x] A late call cannot be consumed by a newer turn or session.
- [x] The delayed-post regression fails before the fix and passes afterward.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #9 (merge caa6eb0, fix commit e7f5e09): bridge calls register at POST time, are refused when no step is consuming, settle on cancellation/exit/close/turn end and carry a per-conversation nonce (stale URLs 404), with three red-first scenarios and a recorded 66/66 green run. Re-verified on main e8ac062dd32847af6ba4568817ffc5e63043ad83: tests 'a tool call posted after the step returned is refused within a bounded time', 'cancelling the session settles a tool call posted after the step returned' and 'a late call from a closed conversation cannot be consumed by a newer turn' pass in the full suite (10 consecutive green runs, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit a83dd51 for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
