# 11: Superman adoption cleanup

**What to build:** The initialized Superman and Archgate configuration runs honest local gates for the current JavaScript package.

**Blocked by:** spec/opencode-agy-agent-rust

**Status:** blocked

Status explanation: partial implementation on main (PRs #2/#7/#16/#17, incl. 6e23368 G2/G3 fixes and package-lock.json removal); open ACs parked for owner decisions: AC6 (G1-G13 all green — skills verify, G11 chain, Trivy residual), AC9 (doctor/pre-pr clean head — owner-decision red, Mac mini provisioning), AC3 (seven planned rules deferred by spec.md line 122). Owner decision pending

**Kind:** refactor

## Observed evidence

- Archgate 0.63.0 skips an ADR when the change set touches none of its files. The earlier total 0 came from 58 untracked adoption files not matching GEN-003’s src/**/*.js and package.json scope, not from an invalid rule module.
- A native-CLI red probe in src exited 1 with spawn-funneled failing at line 2; a compliant in-scope probe exited 0 with total 3 and passed 3. Both probes were removed.
- test/architecture-cli.test.mjs runs those fixtures through the real CLI. A fake CLI reporting a vacuous zero-rule pass makes both tests fail; native Archgate 0.63.0 makes both pass. The complete suite then passed 51/51, and Biome lint passed on the new test.
- A traced superman gate pre-pr --gate G1 run executes Archgate in a tracked-HEAD snapshot under the temporary superman-snap directory. Because .archgate is still untracked, that snapshot has no .archgate directory; Archgate exits 1 with empty stdout, which Superman reports as invalid JSON. The identical native command in the repo returns valid JSON with total 3 and passed 3. A clean-head run remains required.

## Acceptance criteria

- [ ] tsrs with checkJs, Biome lint, node --test and the real Archgate CLI pass without new suppressions, disabled rules or raised baselines; GEN-003 is evaluated with an integrated red fixture.
- [ ] GEN-001 source-link and both GEN-002 rules have violating red and passing green fixtures through the real CLI. GEN-003 fixtures cover spawn, spawnSync, exec, execSync, execFile, execFileSync and fork, plus storage and stable identity; the current omission of exec and execSync is an open red fixture.
- [ ] Planned facade-import, blind-write, env-funnel, redaction, token-transport, protocol/storage-namespace and package-export rules are implemented with fixtures or explicitly deferred by spec decision; no coverage claim exceeds evaluated rules.
- [ ] The generated GEN-002 YAML and shell parsing is reviewed against readYAML and reduced or justified through the spec flow.
- [ ] The package manifest and lockfile reproduce every gate tool and script with lifecycle scripts disabled; runner shims are not the only installation path.
- [ ] Every required G1-G13 outcome is green or explicitly declared n/a through the spec flow, with no undeclared n/a, invalid Archgate JSON or missing gate metadata.
- [ ] The prose-comment baseline is recorded with superman comments record and subsequent changes only lower it.
- [ ] The dependency scan and declared lockfile format agree through a reviewed package-manager decision.
- [ ] superman doctor and superman gate pre-pr pass on a clean head; external provisioning acts are recorded with exact output rather than bypassed.
- [ ] The schema reference is portable and CI installs locked dependencies with lifecycle scripts disabled.
