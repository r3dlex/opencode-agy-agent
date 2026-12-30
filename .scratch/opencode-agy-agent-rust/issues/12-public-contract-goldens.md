# 12: Public-contract goldens

**What to build:** The approved external contracts are frozen with passing tests before any implementation moves behind them.

**Blocked by:** spec/opencode-agy-agent-rust, 01, 02, 03, 04, 05, 06, 07, 08, 09

**Status:** resolved

Status explanation: implementation merged on main via PR #15 (merge 48d20c6; golden commits 1e078d7, d6327a4, 80fcdad); AC coverage verified on main e8ac062 in the 2026-12-30 reconciliation (all ten golden coverage areas present by test name, goldens pass in the full suite, no test file ever deleted)

**Kind:** refactor

## Acceptance criteria

- [x] Golden coverage exists for OpenCode registration and hooks, AI SDK streaming, ACP NDJSON, both bridge transports, settings, storage rows, usage RPC, notices, containment and package contents.
- [x] Each golden has an independent expected value and a demonstrated failing fixture when the contract changes.
- [x] The current JavaScript implementation passes every golden before a Rust adapter is introduced.
- [x] No host compatibility test is removed until its replacement passes.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #15 (merge 48d20c6, commits 80fcdad, d6327a4, 1e078d7): golden tests with hard-coded expected values for registration/hooks, AI SDK streaming, ACP NDJSON, both bridge transports, settings, storage rows, usage RPC, notices, containment and package contents, each with per-golden red evidence via reverted temporary mutations (t12-red-*.log) and a recorded 143/143 green run. Re-verified on main e8ac062: all ten coverage areas confirmed by test names, all goldens pass in the full suite (10 consecutive green runs, each 159/159, logs t19-verify-20261230/), and git log --diff-filter=D on test/ shows no test file has ever been deleted. All four acceptance criteria are supported; status set to resolved. Note: ticket 13's blocker chain still includes ticket 02, which is outside this sweep.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit 34ad4f2 for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
