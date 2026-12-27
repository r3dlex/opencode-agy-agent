# Human-only provisioning

Agents record provisioning failures with exact command output and stop the affected gate or ticket. They do not change credentials, identity, remotes, tool pins or policy inputs to make a failure disappear.

## Verified local provisioning

- SUPERMAN_APP_KEY_PATH names ~/.config/superman-agent/app.pem. A direct App JWT request returned HTTP 200 with id 5526100 and slug r3dlex-superman-bot. No key material was printed or copied; the other local PEM was rejected and is not used.
- ~/.local/bin/superman grants --allow-net=api.github.com, matching the reviewed forgeCli runtime capability, and sets GH_CONFIG_DIR to ~/.config/superman-agent/gh unless SUPERMAN_AGENT_GH_CONFIG_DIR overrides it. That dedicated config is logged in as r3dlex-superman-bot[bot]; the ambient human login is untouched.
- ~/.zsh_exports_superman, sourced by ~/.zshenv, exports the non-secret App-key path, ARCHGATE_BIN, ARCHGATE_TELEMETRY=0, SUPERMAN_DENO_BIN and SUPERMAN_NODE_BIN.
- ARCHGATE_BIN names ~/.archgate/bin/archgate. The 0.63.0 darwin-arm64 release archive matched the reviewed SHA-256 and the installed binary compared byte-identical with the archived binary. Deno 2.9.9, Node 26 and pnpm 12.29.0 match superman.lock.json.
- .superman/ci/tool-assets.json comes from the canonical Superman checkout and matches its lock pins. The four .superman/deno-bootstrap/runtime-*.json manifests were copied from that checkout and every declared SHA-256 digest verified.
- Origin now uses HTTPS without embedded credentials and authenticates through the dedicated bot gh credential helper; pushes of spec/opencode-agy-agent-rust succeeded. The App installation (id 176536987) verifiably covers twelve repositories including r3dlex/opencode-agy-agent with contents:write and pull_requests:write, verified through the GitHub API; identity.agent.app.repos declares the same list.
- The toolchain manifest migrated to pnpm: packageManager pnpm@12.29.0, gate tools pinned as devDependencies, pnpm-lock.yaml generated with pnpm 12.29.0 (pnpm import preserving @opencode/plugin@2.4.1) and verified with a real install. The CI workflow runs the sanctioned install step. package-lock.json is retained because its removal is outside the spec-kind allowed path set (G4); a ticket-kind PR under ticket 11 removes it.
- Push authentication uses ~/.config/superman-agent/refresh-auth, which mints a one-hour App installation token into the bot gh keyring. The owner runs it before push sessions; tokens expire after one hour.

## Remaining human-only acts

| Current signal | Human act | Agent record |
| --- | --- | --- |
| macos-arm64 and linux-arm64 runners have pnpm 12.16.1; the lock pins 12.29.0, so superman doctor fails there | Install pnpm 12.29.0 on both runners (or approve a re-pin through the spec flow) | Exact doctor output from CI run 52109873511 and 52147215166 |
| linux-arm64 runner: the CI pnpm install step itself failed | Diagnose the runner (log pending at record time); likely the same stale pnpm | CI run 52147215166 job 161249556831 |
| First PR cannot be merge-ready | merge-ready evaluates the protected identity inventory at the base sha (11eeb7f, pre-adoption) with no Gate-1 exemption; the approver reviews and merges PR #1 manually on GitHub | superman merge-ready 1 output; review-identity.md |
| Push token expires after one hour | Run ~/.config/superman-agent/refresh-auth before each push session, or automate it (owner decision; agents do not set up credential automation) | gh auth status HTTP 401 output |
| Local superman doctor exits 1 on the push credential helper | The helper string uses an env-prefix form that does not match the allowed /^!(?:[A-Za-z0-9._\/@:-]+\/)?gh[ \t]+auth[ \t]+git-credential$/u pattern; reconfigure the helper to the plain form (human credential-config act; agents do not change credential configuration) | Exact output recorded 2026-12-27 at the ticket 11 spec head: doctor: push remote origin uses credential helper !GH_CONFIG_DIR="$HOME/.config/superman-agent/gh" /opt/homebrew/bin/gh auth git-credential |

A dirty-tree pre-PR run is diagnostic only. Clean-head evidence requires a committed, reviewed head and fresh receipts. No missing tool, inapplicable gate or external act is reported as a pass.

## Known-red gates at the spec head (recorded, not bypassed)

Measured on PR #1 (head 88ca616) via CI run 52109873511 and a local superman gate pre-pr diagnostic run, then updated at the ticket 11 spec head (174389e, 6db47f0) with a fresh local superman gate pre-pr run. The owner accepted merging over the recorded code-gate red; every other red has a named owner. None is waived or suppressed.

| Gate | Measured signal | Owner |
| --- | --- | --- |
| Typecheck (tsrs) and G10 Biome lint | Green at fc505c3 and at the ticket 11 spec head: tsrs --noEmit exit 0 with checkJs, biome lint src test exit 0 (warnings and infos only) | Wave 0 landed (86f5dc5); recorded here for history |
| G2 test report | Red at fc505c3 and at the ticket 11 spec head: the gate sniffs the node --test stdout for a JSON report and misparses the concurrency-stress telemetry diagnostic (a bare JSON object printed with t.diagnostic) as a Vitest report with total=0. The fix is a test/** change (emit the telemetry as plain text) and rides the ticket 11 ticket branch | Ticket 11 (ticket branch pending) |
| G11 dependency scan | Trivy reports 47 HIGH/CRITICAL findings at the ticket 11 spec head (1 critical, 46 high): 25 from the legacy package-lock.json (its removal rides the ticket 11 ticket branch; G4 keeps it outside the spec path set) and 22 high all tar 7.5.23, unfixable in any reachable range (ticket 02 commit 3f7e7cd; forcing tar >= 8.0.2 needs the protected /overrides field). Accepted residual recorded in spec.md; Trivy ignore files are forbidden (SUP-007) | Ticket 02 residual + ticket 11 record |
| G3 knip | knip.json, the knip 6.56.0 devDependency and the superman.lock.json pin landed on the ticket 11 spec branch; knip still reports four dead src exports (APP_DATA_DIR, AcpError, IDLE_MS, TOOL_WAIT_MS) whose export-keyword removal is src work riding the ticket 11 ticket branch | Ticket 11 (spec branch done, ticket branch pending) |
| G5 duplication ratchet | Declared n/a in .superman/ci/mutation-delegations.json (pre-pr/ci/nightly x 3 legs): the default corpus src/**/*.ts matches no files in this JavaScript repository; jscpd runs at pre-commit on staged sources and the recorded ticket 11 verification shows zero clones at 50 tokens across src, test and test-support | Ticket 11 (declared) |
| G6 mutation | Declared n/a through gates.mutation.engines in superman.config.json (ts, status n/a): mutation testing is not activated for this JavaScript repository; no stryker.config.json is authored because the Stryker path requires testRunner vitest, which this node:test repository does not have | Ticket 11 (declared) |
| G8 traceability, G9 replay | Declared n/a in .superman/ci/mutation-delegations.json for pre-pr, ci and nightly across macos-arm64, linux-x64 and linux-arm64 (non-ticket PR kind / non-code PR kind / post-merge run on main) | Ticket 11 (declared) |
| G12 wiki | Declared unarmed in .superman/ci/mutation-delegations.json for pre-pr, ci and nightly across all three legs; gates.wiki stays disabled | Ticket 11 (declared) |
| skills verify | Stays red: superman.config.json has no skills configuration. The embedded config schema enforces minItems 1 on skills.pocock and skills.overlay, so an honest zero-skill activation is not expressible; activation needs real vendored content on a chore/skills-* branch (skills/** is outside the spec and ticket path sets). The umbrella repository r3dlex/ai-tool-workspace is in the same recorded state | Ticket 11 record; activation owned by a future chore/skills-* branch |
| Policy inventory | Deferred by spec decision (spec.md ticket 11 adoption decisions): on a spec branch, bootstrap.json at base or candidate makes the G4 evaluation run validatePolicyInventories, which requires critical-campaign.json with non-empty anchored groups, mutation-dispositions.json with a non-empty dispositions array whose assumptions carry sha256 digests of real files, and coverage.json with minimums of at least 90. Mutation and coverage tooling are not activated, so authoring those files now would fabricate gate evidence. Gate declarations ride .superman/ci/mutation-delegations.json (read by loadBootstrapPolicy) until the bootstrap.json inventory is adopted together with real mutation and coverage activation | Ticket 11 (deferred with gate-source citation) |
| merge-ready identity | execution-profiles.json and the full bootstrap inventory must exist on main before merge-ready can pass any PR; until then the approver merges manually | Ticket 11 + approver |

Commit history note: 78987be (spec/adoption set) landed without hook enforcement by explicit owner authorization because the G13 comment baseline can only be recorded after the baseline file exists in HEAD; the reviewed hook adapter was restored immediately. f39d102 (G13 baseline), 015f88e (App coverage declaration) and 88ca616 (pnpm migration) all landed with lefthook, the gate and the receipt active.
