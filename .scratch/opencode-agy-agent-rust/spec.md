# spec/opencode-agy-agent-rust: zero-trust Antigravity Rust runtime

## Status

Proposal-time snapshot on spec/opencode-agy-agent-rust: no commit, push, PR, publish or merge had been made. The umbrella link and Superman initialization were local and uncommitted. Eighteen tickets are proposed locally under .scratch/opencode-agy-agent-rust/issues/; none had been claimed or implemented at proposal time. Later commits require separate exact-set authorization and do not change this snapshot.

## Problem Statement

The Antigravity OpenCode provider needs a Rust implementation without losing its current ACP, model, history, tool-bridge, login, usage or reload behavior. Its current permission and session code also has fail-open and concurrency edges that a rewrite must not preserve. Agents need architectural rules that remain enforceable after the rewrite, not only a design document.

## Solution

Keep the small host-evaluated JavaScript facade required by OpenCode and Open Work v2, move portable runtime behavior into a Rust core and sidecar behind frozen public contracts, and land the proven security fixes first. Display the provider as Antigravity Rust while retaining the existing provider and package identifiers. Use crabify’s behavioral-capture and per-unit receipt process when its JavaScript pipeline is ready. Enforce module structure with Archgate and enforce interleaving, permission, credential, containment and host-compatibility behavior with runtime tests.

## User Stories

1. As an OpenCode user, I want the provider displayed as Antigravity Rust, so that I can distinguish it from the existing Antigravity plugin.
2. As an OpenCode user, I want the existing provider and package identifiers to remain stable, so that my saved catalog and session checkpoints are not orphaned by a display rename.
3. As an OpenCode user, I want the Antigravity Rust display name to remain distinguishable from the existing Antigravity plugin, so that I can select the intended provider.
4. As a user running a foreign agy tool, I want every permission request to fail closed when no matching reject option exists, so that an allow-only response can never execute the tool.
5. As a user running OpenCode tools, I want tool ownership determined from structured session and tool identifiers, so that arguments containing a server name cannot cause auto-approval.
6. As a user sending concurrent turns in one session, I want one serialized owner and one event consumer, so that prompts, tool calls and stream parts are neither duplicated nor lost.
7. As a user whose tool call arrives late, I want the bridge call settled or refused within a bounded time, so that agy does not stall until its own timeout.
8. As a user whose account or quota changes, I want bounded, explicitly owned recovery, so that retries cannot recurse forever or repeat accepted tool effects.
9. As a user reloading OpenCode, I want old runtime generations to drain without closing a successor, so that active generations are not cut off.
10. As a user on macOS, Linux or Windows, I want every spawned runtime contained before its first protocol byte, so that a failed containment setup refuses the spawn.
11. As a user reading diagnostics, I want credentials, account identifiers, permission parameters and message bodies redacted at the write seam, so that logs do not become a secondary credential store.
12. As a maintainer, I want dependency advisories resolved through tested upgrades, so that critical spawn and archive-extraction vulnerabilities are not ignored or blindly auto-fixed.
13. As a maintainer, I want Archgate rules with red fixtures and runtime regression tests, so that future agents cannot reintroduce the prohibited structures or races unnoticed.
14. As a maintainer, I want the existing public contracts frozen before implementation moves, so that the Rust adapter can be compared against the current behavior rather than against a new interpretation.
15. As a maintainer, I want inaccessible evidence and unenforced claims recorded explicitly, so that the project does not claim cross-machine diagnosis, upstream capabilities or malicious-insider protection it does not have.
16. As an Open Work user, I want the plugin to load in the v2 engine with its spawn, storage, browser and keyring permissions explicit, so that the app can use Antigravity Rust safely.
17. As an Open Work Connect user, I want a connected client to reach the engine where the plugin is loaded, so that pairing leads to a usable provider rather than only a connected transport.
18. As a maintainer, I want each converted unit to carry differential and fuzz evidence plus a receipt, so that the Rust migration proves behavior instead of relying on compilation.

## Implementation Decisions

- OpenCode's current loading contract requires a host-evaluated JavaScript facade. A literal all-Rust package is out of scope unless OpenCode gains a native loading contract.
- Open Work support targets its v2 engine. The v1 engine cannot load this OpenCode 2.x plugin, and Open Work Connect pairing does not itself inject or load a provider plugin.
- Open Work v2 compatibility requires a verified plugin-injection path and explicit runtime permission evidence. The current build's generated config and missing local user-plugin path remain blockers, not claims of support.
- The provider display name becomes Antigravity Rust. The provider ID, package ID, protocol identifiers and storage namespaces remain unchanged in this repository.
- Coexistence evidence is limited to this provider and the existing Antigravity plugin. No other provider repository or identity is changed by this spec.
- Existing external seams are frozen before implementation moves: OpenCode exports and hooks, AI SDK streaming, ACP NDJSON, the local tool-bridge HTTP and stdio protocols, settings, storage rows, usage RPC, notices, containment and package contents.
- Security fixes land before Rust implementation slices. Each fix starts with a red test at an existing public seam.
- The session runtime deepens incrementally behind the current facade. The current TypeScript implementation and the Rust sidecar are two adapters; a smaller interface is adopted only after parity evidence justifies it.
- Ports are introduced only where production and test adapters justify them: ACP transport, session storage and ownership, containment, diagnostics and the tool relay. Pure conversion remains inside the module.
- Permission selection never falls back to an arbitrary option. A missing exact reject outcome produces an explicit refusal or cancelled result. Own-tool recognition uses structured identifiers rather than serialized substring matching.
- Each session has one serialized run owner and one turn-event consumer. Entry creation, late bridge calls, cancellation and checkpoint transitions have bounded waits and explicit ownership.
- Recovery and model or usage refreshes are bounded. A rejected prompt does not consume the next user message, and an accepted turn is never blindly replayed.
- Runtime generations drain explicitly. A stale generation cannot close its successor, and a replacement process cannot start beside an unconfirmed tree.
- Every child is contained before its first protocol byte. Credential ownership remains inside agy; the plugin never reads, stores or forwards Google credentials.
- Diagnostic redaction is mandatory at the encode and write seam. Permission parameters, account identifiers, tokens and message bodies are excluded by construction.
- Cross-process checkpoint transitions use atomic ownership and monotonic updates where the storage adapter can provide them. Residual limitations are documented instead of claiming coordination the host cannot prove.
- Archgate enforces module, import, identity and adapter structure using its RuleContext data access and AST helpers. Runtime tests enforce behavior under interleaving. Malicious code already inside the OpenCode process is an explicit out-of-scope attacker.
- Dependency upgrades are separate tested slices. npm audit fix is not accepted as evidence or as an autonomous change.
- Rust conversion uses crabify’s probe, spec approval, design, plan, faithful, idiomatic, validate and receipt pipeline for JavaScript source. Behavioral capture replaces a mechanical C-style faithful stage. AGI Rust slices wait for the corresponding crabify capability rather than assuming the v0 skeleton implements it.

## Testing Decisions

- Tests observe public behavior, not private fields. Existing seams are preferred over new ones, and each bugfix has one red-to-green vertical slice.
- The approved seams are OpenCode registration and hooks, AI SDK model streaming, ACP stdio, the local tool-bridge HTTP endpoint and stdio framing, storage rows, usage RPC, notices, containment and package contents.
- The existing node:test suite and FakeToolAgy driving the real loopback HTTP bridge are the prior art. New concurrency tests use delayed fake ACP peers and real bridge requests rather than module mocks.
- The permission repro must prove that allow-only options never satisfy a reject request. Additional red cases cover structured own-tool confusion, two concurrent first runs, a late bridge POST, split refusal chunks, allow-only permission options and unbounded refresh retries.
- Archgate rules use readFile, glob, grep, grepFiles, readJSON, readYAML, ast, findAstNodes, fileAtBase and structured report methods where each fits. By the end of ticket 11, every rule has a violating red fixture and a passing green fixture; the current working tree has those fixtures only for GEN-003.
- Current static rules cover GEN-001 source links, GEN-002 workflow gate usage and GEN-003 spawn, storage and provider identity. Ticket 11 owns the missing GEN-001/002 fixtures, exec and execSync spawn coverage, and review of the generated GEN-002 parser. Facade-import, blind-write, env-funnel, redaction, token-transport, protocol/storage-namespace and package-export rules remain planned coverage until their own fixtures land. No static rule is presented as proof of atomicity, exactly-once delivery or containment behavior.
- Runtime tests cover permission refusal, same-session serialization, late calls, checkpoint monotonicity, generation drain, credential-state transitions, redaction coverage and containment ordering on every supported platform.
- The existing compatibility suite remains until each Rust replacement passes. Rust slices add cargo fmt --check, cargo clippy and cargo test without removing the host loading tests.
- Live agy activation and, when available, coexistence with the existing Antigravity plugin are opt-in evidence recorded separately from the deterministic suite. No live claim is made from source inspection alone.
- Open Work tests cover v2 plugin loading, registration and streaming, sandbox and external-directory permissions, child spawning, storage location, browser sign-in and keyring access. Connect evidence must show a paired client using the provider through the engine; transport pairing alone is insufficient.
- Crabify evidence includes the requirements ledger, human-approved recovered spec, scenario capture, differential and fuzz results, unsafe ratchet where applicable, and a receipt per converted unit that names untested behavior.

## Out of Scope

- A pure-Rust OpenCode plugin without an upstream native loading capability.
- Open Work v1 support, or a production Open Work Connect claim without a verified plugin-injection path, pairing key and runtime permission evidence.
- Treating crabify’s current v0 spec-phase skeleton as an implemented JavaScript conversion pipeline.
- Reading, copying, refreshing or forwarding Google credentials, or modifying the unmodified agy runtime.
- Protecting against malicious code already executing inside the OpenCode process. Accidental stale routing and cross-process ownership are in scope; co-resident malicious memory access is not claimed to be solved.
- Work in any other provider repository, cross-repository identity migration, or collection of logs from another machine without direct access and explicit read-only authorization.
- Blind npm audit fix, dependency downgrades, gate waivers, inline suppressions, force pushes, tags, publishing or merges.
- Renaming provider IDs, package IDs or storage namespaces without a separate migration spec.

## Further Notes

### Refined implementation prompt

Preserve the current Antigravity feature set while making the provider visibly Antigravity Rust and technically safer. Freeze the existing public contracts first. Land fail-closed permission, exact tool identity, same-session serialization, bounded recovery, generation drain, redaction and containment fixes with red tests before moving behavior. Prove Open Work v2 loading, permissions and Connect use before calling the host compatible. Then use crabify’s behavioral-capture and receipt process to introduce a Rust core and sidecar incrementally behind the current facade, replaying the same contract and concurrency tests against both adapters. Keep provider and package identifiers stable unless a separate migration spec approves otherwise. Use Archgate for structure and runtime tests for behavior; record every claim that neither can prove.

### Verified baseline

- The umbrella contains opencode-agy-agent -> ../opencode-agy-agent, and .git/info/exclude ignores the link. The checkout itself remains a separate repository.
- Superman initialization is local on spec/opencode-agy-agent-rust. Archgate 0.63.0 change-scopes every check against origin/main; GEN-003 was previously skipped because none of the 58 untracked adoption files matched src/**/*.js or package.json. Native CLI probes now prove activation: an in-scope spawn outside the adapters exits 1 with spawn-funneled at line 2, and a compliant in-scope file exits 0 with total 3 and passed 3. test/architecture-cli.test.mjs preserves both fixtures and fails against a vacuous zero-rule CLI.
- After npm ci --ignore-scripts, the complete node --test suite passes 51/51 with ARCHGATE_BIN pointing to native Archgate 0.63.0, including three focused rule fixtures and two real-CLI integration tests. Biome lint passes on the new CLI test.
- tsrs with allowJs and checkJs reports 65 errors, concentrated in session implementation and tests. Biome reports 5 errors, 4 warnings and 12 infos. These remain visible adoption work, not suppressed findings.
- Local provisioning now uses the valid App key at ~/.config/superman-agent/app.pem (direct /app returned 200 for app 5526100, r3dlex-superman-bot), the dedicated agent gh config, native Archgate verified byte-identical to the reviewed release, matching Deno/Node/pnpm pins, and canonical tool assets plus four verified runtime digests. Remaining doctor/next blockers are the SSH push remote and App installation coverage: the installation covers r3dlex/superman but not r3dlex/opencode-agy-rust-agent. No remote or installation scope was changed.
- Dirty-tree superman gate pre-pr --gate G1 still reports invalid JSON because the gate runs in a tracked-HEAD snapshot that omits the untracked .archgate directory; native Archgate exits 1 with “No .archgate directory found” and empty stdout. The same exact native command in the repo returns valid JSON with total 3 and passed 3. Clean-head proof requires an authorized reviewed commit; the dirty-tree guard was not bypassed. Typecheck, gate metadata, comment baseline and lockfile debt remain in ticket 11.
- npm audit --omit=dev reports 20 vulnerabilities: 16 moderate, 1 high and 3 critical. Findings include Windows cross-spawn injection through the OpenCode dependency tree and tar extraction containment issues.
- The ACP wire repro outside the repository returned allow-1 for a foreign tool when only allow options existed and the session requested reject_once. The permanent regression test must start from this red result.
- Source inspection also confirms serialized substring own-tool matching, unsynchronized first-entry creation, a single turn waiter, first-chunk-only refusal detection and unbounded refresh recursion. These are ticket hypotheses until their public-seam red tests execute.
- Open Work 0.18.83 bundles opencode2 2.4.6 and opencode 1.18.33. Static evidence matches this plugin to the v2 API only. The v2 config is generated, project config can be disabled, and the only verified extra-plugin merge channel is org or cloud managed policy. No local user-plugin injection path was verified.
- Open Work Connect uses deep-link pairing and local or streamable-HTTP MCP transport. Pairing does not load the plugin. This build embeds only a development Connect verification key, so no production pairing claim is made.
- The umbrella keeps rea-crabify -> ../Personal/AiTool/rea-crabify. Crabify spec PR #1 merged as bdb061c; spec/crabify-v0-superman remains at ad27cbc, ahead 3 of origin/spec/crabify-v0. Ticket 01 is ready once its registry secret and release environment are provisioned; tickets 02-26 remain blocked. The JavaScript faithful stage is not implemented, and the checkout currently contains concurrent uncommitted work that this effort must not overwrite.
- The deterministic advisory gate remains in ticket 02; ticket 11 owns the remaining gate metadata and clean-head proof after the real-CLI Archgate regression test landed in the working tree.

### Evidence limits and external blockers

- The adr-rule skill is not installed. Archgate rules must therefore be authored and reviewed explicitly; no adr-rule execution is claimed.
- Open Work v2 plugin injection, runtime permissions and Connect pairing require app-level evidence or an upstream managed-config path. Until then, compatibility remains blocked.
- Crabify conversion requires its own JavaScript behavioral-capture capabilities and rea with Node 22 or newer. AGI Rust tickets remain blocked until those capabilities and their receipts exist.
- Raw logs, credentials, tokens, Antigravity account identifiers and message bodies stay out of specs, tickets, wiki and vault records. Public GitHub App identity configuration remains in the protected config and agent provisioning/review docs.
- No push, PR, publish or merge is authorized by this spec. Any local commit requires separate exact-set authorization and review; the repository's human-only provisioning steps remain required.

### Ticket 11 adoption decisions (spec flow record)

Recorded while implementing ticket 11 on `spec/opencode-agy-agent-rust--adoption-cleanup`:

- Gate declarations ride `.superman/ci/mutation-delegations.json`, not `bootstrap.json`. On a spec branch, `superman gate pre-pr` runs the G4 path policy, and when `.superman/ci/bootstrap.json` exists at base or candidate the same evaluation runs `validatePolicyInventories` (gateRunner.ts `evaluatePolicyOnly`), which requires `.superman/ci/critical-campaign.json` with non-empty groups whose anchors match real modules, `.superman/ci/mutation-dispositions.json` with a non-empty dispositions array whose assumptions carry sha256 digests of real files, and `.superman/ci/coverage.json` with coverage minimums of at least 90. Mutation testing and coverage tooling are not activated in this repository, so authoring those files now would fabricate gate evidence. `loadBootstrapPolicy` (stageQuality.ts) reads gate declarations from `.superman/ci/mutation-delegations.json` as well, so the G4/G5/G8/G9/G12 n/a and unarmed declarations ride there until the bootstrap.json policy inventory is adopted together with real mutation and coverage activation. This matches the ai-tool-workspace pattern.
- G6 mutation is declared n/a through `gates.mutation.engines` in superman.config.json (schema-sanctioned `{language, status: "n/a", reason}` entries): mutation testing is not activated for this JavaScript repository, the node:test suite is the behavior gate, and mutation engines activate with the Rust tickets through their own engine declarations. No `stryker.config.json` is authored because the Stryker path of the gate requires `testRunner: "vitest"`, which this node:test repository does not have. This matches the ai-tool-workspace pattern for repositories without a vitest mutation toolchain.
- G11 accepted residual: Trivy reports 47 HIGH/CRITICAL findings at the ticket 11 spec head (1 critical, 46 high). 25 come from the legacy `package-lock.json` (including the cross-spawn critical that ticket 02 cleared in `pnpm-lock.yaml`); its removal rides the ticket 11 ticket branch because `package-lock.json` is outside the spec-kind allowed path set. The remaining 22 high findings are all tar 7.5.23, unfixable within any reachable range because every `@opencode/util` release exact-pins pacote/node-gyp lines requiring tar ^7.4.3 (ticket 02 commit 3f7e7cd); forcing tar >= 8.0.2 needs the protected `/overrides` field. Upstream watch on `@opencode/util` continues; the residual is recorded here rather than suppressed (Trivy ignore files are forbidden by SUP-007).
- G7 skills verify stays red: `superman.lock.json` exists, so G7 runs `superman skills verify --ci`, which fails with "superman.config.json has no skills configuration". The embedded config schema enforces minItems 1 on `skills.pocock` and `skills.overlay`, so an honest zero-skill activation is not expressible in config; activating skills needs real vendored content on a `chore/skills-*` branch (`skills/**` is outside the spec and ticket path sets). The umbrella repository r3dlex/ai-tool-workspace is in the same recorded state.
- G2 and G3 stay red on the spec branch by construction: the G2 test-report acceptance misparses the concurrency-stress telemetry diagnostic (a bare JSON object on stdout) as a Vitest report, and G3 knip reports four dead src exports (APP_DATA_DIR, AcpError, IDLE_MS, TOOL_WAIT_MS). Both fixes are src/** or test/** work and ride the ticket 11 ticket branch.
- Criterion 3 planned rules (facade-import, blind-write, env-funnel, redaction, token-transport, protocol/storage-namespace, package-export) are explicitly deferred by this spec decision: no fixtures exist for them yet and no coverage claim is made for them. They remain planned coverage until their own fixtures land (Testing Decisions).
- Criterion 4 GEN-002 review: the generated YAML and shell parsing in `GEN-002-tests-through-superman.rules.ts` was reviewed against `RuleContext.readYAML`. readYAML returns position-free parsed values (rules.d.ts `ReadYamlResult` carries no line or column information), while every GEN-002 violation report carries `file` and `line`; a readYAML-based rewrite cannot produce the required line-accurate reports without a second positional pass, which is what the line parser is, and the shell segment splitting is orthogonal to YAML parsing. The review found no dead constants (every declared regex is used). Decision: justified through the spec flow; the line-accurate parser stays, and the review is recorded in the GEN-002 ADR.

### Wave reorder decision (owner, 2026-12-28)

The owner reordered the wave by direct instruction: tickets 13-16 (Rust pure
core, ACP sidecar, containment bridge, release/CI) proceed BEFORE tickets 17
(crabify JavaScript conversion pipeline) and 18 (Open Work v2/Connect). The
"Blocked by" headers in issues/13-rust-pure-core.md and
issues/16-release-and-ci.md that reference 17 and 18 are superseded by this
record; 14 and 15 keep their sequential dependency on 13 and 14.

Recorded consequence, accepted by the owner: the Rust slices in 13-16 proceed
without the crabify parity-receipt process until ticket 17 lands. Ticket 13's
contract criteria still apply through the ticket-12 golden tests (the same
public contract tests must pass against the JavaScript and Rust
implementations). Tickets 17 and 18 remain required and are scheduled after
ticket 16; their own blockers (human approval of the crabify requirements
ledger, CARGO_REGISTRY_TOKEN, the release environment, upstream crabify
tickets 05/06/10, and an Open Work v2 host) are unchanged.

### Ticket 02 residual accepted (owner decision 2026-12-28)

The owner declares the ticket-02 tar residual an ACCEPTED RESIDUAL via the spec flow: no scanner exclusions (structurally forbidden by superman rule SUP-007), no checker changes, and no upstream contact (anomalyco/opencode SECURITY.md bans AI-generated security reports). The human-filed upstream report draft at /private/var/folders/pn/wg77yf4503nb03q5f92gt0xm0000gp/T/opencode/upstream-report-draft.md is referenced, not filed.

Evidence summary: 22 HIGH + 5 moderate findings, all in transitive maintainer tooling. tar@7.5.23 is reached only via @opencode/plugin > @opencode/util > @npmcli/arborist > pacote@21.5.1 / node-gyp@12.4.0. Blast-radius proof: a Node resolve-hook while importing the SDK entry and all plugin src modules recorded ZERO resolutions of tar, pacote, node-gyp or @npmcli/arborist (dormant lazy dynamic imports in @opencode/util's Npm service). Fixed version tar 8.0.2 audits clean. Upstream fix shape: widen @opencode/util's exact pins or move the subtree to a tooling package. The 5 moderate findings are glob@13.0.5, minimatch@10.2.5 and the tar moderate advisory GHSA-p96f-8xj2-g85p.

Distinct vulnerability IDs (trivy VulnerabilityID, deduped from trivy-report.json; all tar/HIGH):
- CVE-2026-140118
- CVE-2026-140119
- CVE-2026-140229
- CVE-2026-140230
- CVE-2026-140231
- CVE-2026-140234
- CVE-2026-140235
- CVE-2026-140236
- CVE-2026-140238
- CVE-2026-140239
- CVE-2026-140240
- CVE-2026-140241
- CVE-2026-140242
- CVE-2026-140244
- CVE-2026-140245
- CVE-2026-140246
- CVE-2026-140247
- CVE-2026-140248
- CVE-2026-140249
- CVE-2026-140250
- CVE-2026-140251
- CVE-2026-140252

Reversal path: an upstream pin fix (widen @opencode/util's exact pins to accept tar >= 8.0.2, or move the pacote/arborist subtree into a tooling package) or a local override via pnpm-workspace.yaml overrides (pnpm 12 reads overrides from pnpm-workspace.yaml, not package.json).

### Tar 8 override decision (relayed owner decision 2026-12-30 22:01 IST — mechanism scoped by owner ruling 2026-12-30 19:25 CET, see record below)

Record timestamp (UTC): 2026-12-30T16:40:33.196Z. Relay channel: orchestrator. Relayed decision timestamp: 2026-12-30 22:01 IST. Andre's DECISION is recorded only as relayed by the orchestrator; no additional acceptance is recorded for Andre.

Decision text, verbatim:

> "Yes" to overriding tar to >= 8.0.2 via the pnpm overrides (protected /overrides field) to clear the 22 HIGH Trivy findings. Dependency chain: @opencode/plugin -> @opencode/util -> pacote / @npmcli/arborist -> tar 7.5.23. CONDITIONAL on the full test suite and all gates passing with tar 8 (major bump) — prove @opencode/util still works. Do NOT add Trivy ignore or exclusion files (SUP-007). Do it via the proper spec/ticket PR route, record the approval and the residual-risk change in spec.md and docs/agents/provisioning.md, open one PR with independent review. IF TAR 8 BREAKS ANYTHING: STOP and report rather than weakening checks.

The prior prose-only residual acceptance above is historical and is superseded by this override decision for the tar remediation path; its evidence, vulnerability ID list and reversal path are preserved unchanged above.

Historical mechanism and old-DB evidence (SUPERSEDED): pnpm-workspace.yaml contained overrides: tar: '>=8.0.2'. pnpm 12.29.0 accepted the file without a packages: field. The historical install completed with 6 packages downloaded and 238 reused; pnpm why tar reported only tar@8.2.3 in that superseded experiment. The historical baseline gate-mirroring Trivy 0.77.0 scan of e8ac062 exited 1 with 22 HIGH findings, all tar in pnpm-lock.yaml, and 0 CRITICAL findings; local evidence path omitted. A later independent same-DB rescan of e8ac062 recorded 26 HIGH findings (22 tar@7.5.23 plus 4 ws@8.23.0), as recorded in the scoped record below.

Conditional verification result: SUPERSEDED — see the scoped ruling record appended below (owner ruling 2026-12-30 19:25 CET). At the 2026-12-30T16:40:33.196Z load check, uptime reported 1-minute load 40.18 (>= 40), so the after-override Trivy scan, full node --test suite, typecheck, lint, duplication, knip, Archgate, hook-gated commit and @opencode/util import/resolve-hook proofs are deferred. No after count, suite result, gate result or @opencode/util compatibility claim is made. The required condition remains that the full suite and all gates pass with tar 8 and @opencode/util still works; any breakage requires STOP and a report, with no weakened checks or Trivy ignore/exclusion files.


### Tar override scoped ruling (relayed owner decision 2026-12-30 19:25 CET)

Record timestamp (UTC): 2026-12-30T18:34:28Z. Relay channel: orchestrator. Relayed decision timestamp: 2026-12-30 19:25 CET. Andre's approval is recorded only as relayed by the orchestrator; no additional acceptance is recorded for Andre. This ruling scopes the override mechanism and supersedes the 22:01 IST global-override decision above; that record is preserved as history.

Decision text, verbatim (relayed):

> "override tar only outside node-gyp and pacote, even if some Trivy findings remain. Scope the pnpm override to tar >= 8.0.2 (no lower than 8.0.2) everywhere except the node-gyp and pacote dependency paths, which keep their tar 7. Use protected-field routing as before. No Trivy ignore or exclusion files (SUP-007). Verify the full test suite, node-gyp streaming header extraction and pacote tarball extraction, then report exactly which Trivy findings remain. Commit and open a PR only if those pass, with the remaining findings recorded in the PR body."

Mechanism: pnpm-workspace.yaml overrides are scoped — tar: '>=8.0.2' globally, with 'node-gyp>tar': '^7.5.4' and 'pacote>tar': '^7.4.3' carve-outs so the node-gyp and pacote dependency paths keep tar 7. Empirical result on this tree: every tar edge in the dependency graph sits under node-gyp or pacote, so no tar >= 8 instance exists anywhere; the carve-out ranges resolve to the latest tar 7.x, bumping the kept instance from 7.5.23 to 7.5.24 (7.5.24 fixes one of the 22 baseline advisories). The lockfile records the overrides block and the 7.5.23 -> 7.5.24 bump; no other dependency changes.

Historical author-run verification (executed 2026-12-30 ~19:31 local, 1-minute load 7-8, sequential; old-DB counts are preserved only as history):
- Full suite node --test --test-concurrency=1 --test-reporter=tap: exit 0, 159 tests / 159 pass / 0 fail.
- node-gyp streaming header extraction: node-gyp@12.4.0 install downloaded node-v26.15.1-headers.tar.gz from nodejs.org (HTTP 200), verified SHASUMS256.txt, and stream-extracted with tar@7.5.24: exit 0 ("gyp info ok 26.15.1").
- pacote tarball extraction: pacote@21.5.1 extracted is-number@7.0.0 from the npm registry, resolving tar@7.5.24: exit 0.
- Historical old-DB Trivy result (exact G11 argv, Trivy 0.77.0): 21 HIGH, all on tar@7.5.24; the local ID-list path is omitted. No Trivy ignore or exclusion files were found (SUP-007 honored).
- Independent zero-trust rescan of head 96f6054d1f3bab5006f2e18703a52cb0ac5ececf with Trivy 0.77.0 and DB 2 artifact downloaded at 2027-01-02T07:52:08+01:00: exit 1, 25 HIGH and 0 CRITICAL, comprising 21 tar@7.5.24 plus 4 ws@8.23.0 findings; head report CreatedAt 2027-01-02T07:52:09.349406+01:00. The same-DB base e8ac062 scan reported CreatedAt 2027-01-02T07:52:24.705668+01:00 and 26 HIGH (22 tar@7.5.23 plus 4 ws@8.23.0). Relative to the same-DB base scan, the head scan adds no finding IDs and drops one tar ID (CVE-2026-140242, fixed by the 7.5.23 -> 7.5.24 bump); relative to the historical old-DB scans, the DB update added the 4 ws@8.23.0 IDs. G11 remains red.
- Gates (tsrs, biome ci, jscpd, knip, archgate base + full inventory): results recorded in the PR body evidence section.

Remaining risk at independently scanned head 96f6054d1f3bab5006f2e18703a52cb0ac5ececf: 25 HIGH findings remain, comprising 21 tar@7.5.24 and 4 pre-existing ws@8.23.0 findings; the same-DB base has 26 HIGH (22 tar@7.5.23 and the same 4 ws). The historical registry check recorded no pacote release accepting tar >= 8; local evidence path omitted. Clearing the tar residual requires an upstream pacote release accepting tar >= 8 or an @opencode/util release that stops pinning the pacote/node-gyp toolchain. The ws residual remains separately recorded. G11 stays red and this record grants no waiver. Independent review found exactly two current direct tar dependents (node-gyp and pacote) and no current transitive tar edge. Every future dependency update must recheck each tar edge's immediate parent because the node-gyp>tar and pacote>tar selectors cover direct edges only.
