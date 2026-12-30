# 08: Runtime-generation drain

**What to build:** Plugin reloads and account or quota process swaps drain old generations without closing their successors or leaking processes.

**Blocked by:** 07

**Status:** resolved

Status explanation: implementation merged on main via PR #11 (merge 39702c8, fix 6d4633d, runtime-generation drain); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [ ] A provider request during the unload grace window is cleanly refused or cancels the pending close; it never runs on a runtime scheduled to close.
- [ ] A swapped old process and its bridge resources stop within a bounded time even when an entry is live but idle.
- [ ] A stale finalizer cannot remove or close a newer runtime generation.
- [ ] Reload and process-swap regressions fail on the old lifecycle and pass on the fix.
