# 04: Diagnostic and account redaction

**What to build:** Diagnostics exclude credentials, account identifiers, permission parameters and message bodies by construction.

**Blocked by:** 03

**Status:** blocked

Status explanation: implementation merged on main via PR #6 (merge 0e49588, fix 2c3fca9, redaction at write seams), but the ticket-04 ruling is parked for the owner; set to blocked so no agent records an acceptance. Owner decision pending

**Kind:** behavior

## Observed evidence

The complete 49/49 `node --test` run emitted two `opencode-agy-agent: rejected agy tool permission` diagnostics containing `toolCall.rawInput`. The raw values are intentionally not copied into this ticket. This executes the logging path; the permanent red fixture must assert that equivalent parameters never reach stderr or logs.

## Acceptance criteria

- [ ] Permission failures no longer write raw request parameters to stderr or logs.
- [ ] Account identifiers are not appended to user-visible stream text or diagnostic records.
- [ ] Token-shaped and message-shaped fixtures are redacted at the write seam while safe recovery guidance remains useful.
- [ ] Redaction coverage is tested across normal, error and debug paths.
