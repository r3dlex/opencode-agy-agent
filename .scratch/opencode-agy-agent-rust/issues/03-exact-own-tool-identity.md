# 03: Exact own-tool identity

**What to build:** Tool ownership is determined from structured session, server, tool and call identifiers rather than serialized substring matching.

**Blocked by:** 01

**Status:** resolved

Status explanation: implementation merged on main via PR #4 (merge edbadb2, fix 02a92e3, own-tool identity and bounded own-call bookkeeping); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [x] A foreign call whose arguments embed the session server name is rejected and remains visible in the stream.
- [x] Eager and lazy forms of the session own tools continue to receive allow_once.
- [x] Own-call bookkeeping is bounded and cannot grow for the lifetime of a long session.
- [x] The new confusion cases fail on the old implementation and pass on the fix.

## Reconciliation evidence (2026-12-30 sweep)

Merged via PR #4 (merge edbadb2, fix commit 02a92e3): own-tool detection by prefix or exact ServerName match, own-call IDs capped at MAX_OWN_CALLS (64) with eviction, red-first confusion cases and a recorded 59/59 green run. Re-verified on main e8ac062: tests 'a foreign call embedding the session server name or own prefix is rejected and stays visible', 'allows the session's own oc tools, eager or through call_mcp_tool, and rejects agy's built-ins' and 'own-call bookkeeping stays bounded across a long session' all pass in the full suite (10 consecutive green runs, logs t19-verify-20261230/). All four acceptance criteria are supported; status set to resolved.

Attribution: evidence originally recorded on local branch spec/opencode-agy-agent-rust--ticket-status-sweep (commit f8b588a for this ticket, branch tip de92cef); re-verified read-only against main e8ac062 on 2026-12-30 (merge and fix commits confirmed in main history via merge-base --is-ancestor; PR states confirmed via GitHub; cited test files and named tests confirmed present on main; raw TAP logs t19-verify-20261230 re-checked on disk: 10 logs, each 159 tests, 159 pass, 0 fail, 0 not-ok).
