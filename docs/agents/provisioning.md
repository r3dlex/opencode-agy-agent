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

A dirty-tree pre-PR run is diagnostic only. Clean-head evidence requires a committed, reviewed head and fresh receipts. No missing tool, inapplicable gate or external act is reported as a pass.

## Known-red gates at the spec head (recorded, not bypassed)

Measured on PR #1 (head 88ca616) via CI run 52109873511 and a local superman gate pre-pr diagnostic run. The owner accepted merging over the recorded code-gate red; every other red has a named owner. None is waived or suppressed.

| Gate | Measured signal | Owner |
| --- | --- | --- |
| Typecheck (tsrs) and G10 Biome lint | Red on the pre-cleanup src/test tree at the spec head (spec-kind PRs may not carry code) | Wave 0 (tickets 01+03) turns them green; owner accepted merge-over-red for PR #1 |
| G11 dependency scan | Trivy reported 50 HIGH/CRITICAL findings (2 critical, 48 high) against pnpm-lock.yaml | Ticket 02 (reviewed dependency upgrades; no blind audit fix) |
| G3 knip | knip.json missing; knip must also exit 0 with zero issues and match a tools.knip pin | Ticket 11 |
| G5 duplication ratchet | Observes n/a: the default corpus src/**/*.ts matches no files in this JavaScript repository; needs a bootstrap.json declaration or a JavaScript corpus | Ticket 11 |
| G6 mutation | stryker.config.json missing; mutation testing not activated for this repository | Ticket 11 |
| G8 traceability, G9 replay | Observe n/a on non-ticket / non-code PR kinds; need bootstrap.json declarations with reasons (they run on ticket branches) | Ticket 11 |
| G12 wiki | Observes unarmed; gates.wiki is not enabled | Ticket 11 |
| skills verify | superman.config.json has no skills configuration | Ticket 11 |
| Policy inventory | A .superman/ci/bootstrap.json ratchets in required stages and quality objects plus coverage.json, critical-campaign.json and mutation-dispositions.json, all strictly validated (required stages, full gate lists, coverage metrics, disposition evidence fields). A half-initialized bootstrap.json was measured locally and set aside unpushed because it degrades G8/G9 evaluation; ticket 11 authors the full policy with real values | Ticket 11 |
| merge-ready identity | execution-profiles.json and the full bootstrap inventory must exist on main before merge-ready can pass any PR; until then the approver merges manually | Ticket 11 + approver |

Commit history note: 78987be (spec/adoption set) landed without hook enforcement by explicit owner authorization because the G13 comment baseline can only be recorded after the baseline file exists in HEAD; the reviewed hook adapter was restored immediately. f39d102 (G13 baseline), 015f88e (App coverage declaration) and 88ca616 (pnpm migration) all landed with lefthook, the gate and the receipt active.
