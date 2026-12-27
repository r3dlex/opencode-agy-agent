---
Status: accepted
---

# pnpm is the package manager of record and pnpm-lock.yaml is the scanned lockfile

The repository declares `packageManager: pnpm@12.29.0` and tracks `pnpm-lock.yaml`. Gate G11 requires `pnpm-lock.yaml` and scans it as the lockfile of record, so the dependency scan and the declared lockfile format agree by construction.

## Decision

pnpm is the only package manager of record. `package-lock.json` is a legacy artifact of the pre-pnpm tree: it still carries the old dependency tree, including the cross-spawn critical that ticket 02 cleared in `pnpm-lock.yaml`. Its removal rides the ticket 11 ticket branch because `package-lock.json` is outside the spec-kind allowed path set (G4). Lifecycle scripts stay disabled (`.npmrc ignore-scripts=true`, CI `pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile"), so the manifest and lockfile reproduce every npm gate tool without running install scripts; runner shims are not the only installation path.

## Considered Options

- Keep both lockfiles as co-equal records: rejected, because the dependency scan keeps reporting findings from the stale npm tree and two lockfiles drift apart.
- Remove `package-lock.json` on a spec branch: rejected by G4, which keeps `package-lock.json` outside the spec-kind allowed path set; the removal rides the ticket branch.
- Adopt npm as the manager of record: rejected, because the toolchain pins, the CI install step and the G11 scan all declare pnpm.

## Consequences

- Gate G11 scans `pnpm-lock.yaml` and any other lockfile present; until the ticket branch removes `package-lock.json`, the scan also reports the stale npm tree.
- Dependency changes land as reviewed upgrades of `package.json` and `pnpm-lock.yaml` together, never as a blind audit fix.
- The lockfile-format half of this decision is enforced by G11 (pnpm-lock.yaml required) and the path half by G4; the manager choice itself is a why-decision and stays in this ADR.
