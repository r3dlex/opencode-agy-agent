# 04: Diagnostic and account redaction

**What to build:** Diagnostics exclude credentials, account identifiers, permission parameters and message bodies by construction.

**Blocked by:** 03

**Status:** ready-for-agent

Status explanation: André approved "Approve all and pick up" on 2 Jan 2027 (06:17 Berlin, relayed from his chat message). Ready for agent for the outstanding redaction acceptance evidence. Ticket 03 is reported resolved in this PR; the genuine technical dependency remains in Blocked by and no owner-decision hold is added. The specific ticket-04 ruling referenced by the old explanation is not identified in the ticket, spec, or PR #6 and has no recorded recommendation; that choice remains undecided for André and is not guessed here. André's decision nevertheless marks the ticket ready; AFK scope is strictly the four acceptance criteria below at their existing public diagnostic seams, with results recorded and no acceptance box checked by status alone. The unidentified ruling and every policy alternative remain outside that scope and are not decided by this edit. Implementation from PR #6 remains on main.

**Kind:** behavior

## Observed evidence

The complete 49/49 `node --test` run emitted two `opencode-agy-agent: rejected agy tool permission` diagnostics containing `toolCall.rawInput`. The raw values are intentionally not copied into this ticket. This executes the logging path; the permanent red fixture must assert that equivalent parameters never reach stderr or logs.

## Acceptance criteria

- [ ] Permission failures no longer write raw request parameters to stderr or logs.
- [ ] Account identifiers are not appended to user-visible stream text or diagnostic records.
- [ ] Token-shaped and message-shaped fixtures are redacted at the write seam while safe recovery guidance remains useful.
- [ ] Redaction coverage is tested across normal, error and debug paths.
