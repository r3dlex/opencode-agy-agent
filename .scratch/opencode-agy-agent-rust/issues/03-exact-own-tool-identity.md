# 03: Exact own-tool identity

**What to build:** Tool ownership is determined from structured session, server, tool and call identifiers rather than serialized substring matching.

**Blocked by:** 01

**Status:** resolved

Status explanation: implementation merged on main via PR #4 (merge edbadb2, fix 02a92e3, own-tool identity and bounded own-call bookkeeping); AC coverage on main e8ac062 per the 2026-12-30 reconciliation

**Kind:** behavior

## Acceptance criteria

- [ ] A foreign call whose arguments embed the session server name is rejected and remains visible in the stream.
- [ ] Eager and lazy forms of the session own tools continue to receive allow_once.
- [ ] Own-call bookkeeping is bounded and cannot grow for the lifetime of a long session.
- [ ] The new confusion cases fail on the old implementation and pass on the fix.
