# 16: Release, package and CI gates

**What to build:** Native artifacts, package contents, binary resolution and CI gates are versioned and verified as one release contract.

**Blocked by:** 15; 18 superseded by owner wave-reorder decision 2026-12-28 (spec.md)

**Status:** blocked

**Kind:** refactor

## Acceptance criteria

- [ ] The package allowlist contains the required facade and native artifacts and excludes credentials, raw logs and development-only files.
- [ ] Binary resolution and artifact digests are recorded and verified before execution.
- [ ] macOS, Linux and Windows CI run the host, Rust, Archgate and Superman gates without direct-runner bypasses.
- [ ] A packed-artifact rehearsal passes before any publish step; no tag, publish or merge is performed by this ticket alone.
