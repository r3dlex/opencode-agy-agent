# 03: Exact own-tool identity

**What to build:** Tool ownership is determined from structured session, server, tool and call identifiers rather than serialized substring matching.

**Blocked by:** 01

**Status:** in-progress

**Kind:** behavior

## Acceptance criteria

- [ ] A foreign call whose arguments embed the session server name is rejected and remains visible in the stream.
- [ ] Eager and lazy forms of the session own tools continue to receive allow_once.
- [ ] Own-call bookkeeping is bounded and cannot grow for the lifetime of a long session.
- [ ] The new confusion cases fail on the old implementation and pass on the fix.
