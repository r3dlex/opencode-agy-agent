# 05: Same-session serialization

**What to build:** One session has one entry owner and one turn-event consumer while different sessions remain parallel.

**Blocked by:** 03

**Status:** blocked

Status explanation: implementation merged on main via PR #8 (merge d751c0c, fix 3e82976, per-session serialization); the AC2 regression test rides open PR #36 (head ad18f84) and landing it is the owner merge action, so the ticket stays blocked until that merge

**Kind:** behavior

## Acceptance criteria

- [ ] Two concurrent first runs for one session create one entry and both settle without duplicate or lost events.
- [ ] An interrupt immediately followed by another turn cannot create two consumers for one Turn.
- [ ] Independent session IDs still make progress concurrently.
- [ ] The race tests fail on the old implementation and pass repeatedly on the fix.
