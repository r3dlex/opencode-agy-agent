# 07: Bounded refusal and recovery

**What to build:** Refusal detection, account recovery, model refresh, usage refresh and ACP waits have explicit owners and finite bounds.

**Blocked by:** 06

**Status:** resolved

Status explanation: implementation merged on main via PR #10 (merge 9ea04dd, fix 49e6376, bounded refusal and recovery); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [x] A refusal split across multiple text chunks follows the intended recovery path and never saves a poisoned checkpoint as a normal answer.
- [x] An always-outdated runtime produces a bounded error instead of unbounded recursive refreshes.
- [x] A wedged but living ACP peer cannot hang a request indefinitely.
- [x] A sign-in marker is written only after confirmed success, and an accepted turn is never blindly replayed.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #10 (merge 9ea04dd, fix commit 49e6376): chunk-accumulating refusal detection, bounded models() retries, control-request timeouts and sign-in marker only after log confirmation, with four red-first scenarios and a recorded 71/71 green run. Re-verified on main e8ac062: tests 'a refusal split across text chunks restarts instead of saving a poisoned checkpoint', 'models() bounds refreshes when the runtime stays outdated', 'models() fails within a bounded time when agy never answers', 'signIn writes the marker only after the log confirms success' and 'an accepted turn is not replayed on a fresh process' pass in the full suite (10 consecutive green runs, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 1ed167b for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
