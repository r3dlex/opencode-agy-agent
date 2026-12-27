# 01: Fail-closed permission selection

**What to build:** Every ACP permission response selects only an exact authorized outcome; an allow-only option list can never satisfy a reject request.

**Blocked by:** none

**Status:** ready-for-agent

**Kind:** behavior

## Acceptance criteria

- [ ] The public ACP wire repro that currently selects allow-1 for a foreign tool fails before the fix and passes after it.
- [ ] A missing exact reject outcome produces an explicit refusal or cancelled result, never options[0] or a prefix-related allow outcome.
- [ ] Existing allowed OpenCode tool flows and rejected agy built-ins keep their intended behavior.
- [ ] Evidence names the red and green runs at the ACP stdio seam.
