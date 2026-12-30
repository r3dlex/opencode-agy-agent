# 06: Late bridge settlement

**What to build:** Every local bridge call settles or refuses within a bounded time, including calls arriving after a quiet-window finish.

**Blocked by:** 05

**Status:** resolved

Status explanation: implementation merged on main via PR #9 (merge caa6eb0, fix e7f5e09, bounded late bridge settlement); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [ ] A tool call posted after the step returned cannot leave the HTTP request and agy waiting until the agy timeout.
- [ ] Cancellation, process exit and runtime close settle every outstanding call with the intended result.
- [ ] A late call cannot be consumed by a newer turn or session.
- [ ] The delayed-post regression fails before the fix and passes afterward.
