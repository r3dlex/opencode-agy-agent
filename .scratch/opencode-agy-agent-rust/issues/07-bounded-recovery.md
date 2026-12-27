# 07: Bounded refusal and recovery

**What to build:** Refusal detection, account recovery, model refresh, usage refresh and ACP waits have explicit owners and finite bounds.

**Blocked by:** 06

**Status:** in-progress

**Kind:** behavior

## Acceptance criteria

- [ ] A refusal split across multiple text chunks follows the intended recovery path and never saves a poisoned checkpoint as a normal answer.
- [ ] An always-outdated runtime produces a bounded error instead of unbounded recursive refreshes.
- [ ] A wedged but living ACP peer cannot hang a request indefinitely.
- [ ] A sign-in marker is written only after confirmed success, and an accepted turn is never blindly replayed.
