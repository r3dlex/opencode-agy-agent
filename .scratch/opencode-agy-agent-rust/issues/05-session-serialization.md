# 05: Same-session serialization

**What to build:** One session has one entry owner and one turn-event consumer while different sessions remain parallel.

**Blocked by:** 03

**Status:** in-progress

**Kind:** behavior

## Acceptance criteria

- [ ] Two concurrent first runs for one session create one entry and both settle without duplicate or lost events.
- [ ] An interrupt immediately followed by another turn cannot create two consumers for one Turn.
- [ ] Independent session IDs still make progress concurrently.
- [ ] The race tests fail on the old implementation and pass repeatedly on the fix.
