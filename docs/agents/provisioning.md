# Human-only provisioning

Agents record provisioning failures with exact command output and stop the affected gate or ticket. They do not change credentials, identity, remotes, tool pins or policy inputs to make a failure disappear.

## Verified local provisioning

- SUPERMAN_APP_KEY_PATH names ~/.config/superman-agent/app.pem. A direct App JWT request returned HTTP 200 with id 5526100 and slug r3dlex-superman-bot. No key material was printed or copied; the other local PEM was rejected and is not used.
- ~/.local/bin/superman grants --allow-net=api.github.com, matching the reviewed forgeCli runtime capability, and sets GH_CONFIG_DIR to ~/.config/superman-agent/gh unless SUPERMAN_AGENT_GH_CONFIG_DIR overrides it. That dedicated config is logged in as r3dlex-superman-bot[bot]; the ambient human login is untouched.
- ~/.zsh_exports_superman, sourced by ~/.zshenv, exports the non-secret App-key path, ARCHGATE_BIN, ARCHGATE_TELEMETRY=0, SUPERMAN_DENO_BIN and SUPERMAN_NODE_BIN.
- ARCHGATE_BIN names ~/.archgate/bin/archgate. The 0.63.0 darwin-arm64 release archive matched the reviewed SHA-256 and the installed binary compared byte-identical with the archived binary. Deno 2.9.9, Node 26 and pnpm 12.29.0 match superman.lock.json.
- .superman/ci/tool-assets.json comes from the canonical Superman checkout and matches its lock pins. The four .superman/deno-bootstrap/runtime-*.json manifests were copied from that checkout and every declared SHA-256 digest verified.

## Remaining human-only acts

| Current signal | Human act | Agent record |
| --- | --- | --- |
| Origin uses SSH | Configure the reviewed HTTPS agent-token push remote; the user selected this act for themselves | Current remote form and exact doctor output; do not rewrite it locally |
| App installation covers r3dlex/superman but not r3dlex/opencode-agy-agent | An org or repo admin installs App 5526100 on r3dlex/opencode-agy-agent, or provides a reviewed App installation that covers it | Exact doctor and superman next output; do not broaden declared coverage to hide the missing installation |
| Gate metadata or lockfile is missing | Approve the package-manager and gate configuration through the spec flow | Gate number, exact output and spec decision needed |
| Clean-head evidence is required | Authorize and review a commit of the spec/adoption work | Dirty-tree pre-PR runs use a tracked-HEAD snapshot and are diagnostic only |

A dirty-tree pre-PR run is diagnostic only. Clean-head evidence requires a committed, reviewed head and fresh receipts. No missing tool, inapplicable gate or external act is reported as a pass.

## Gate state at the spec head

Measured with `superman gate pre-commit` in the adoption worktree (typed-seam working tree, spec-allowed files staged): every engineering gate is green except G13, which reads its comment baseline from HEAD and therefore cannot pass before this commit exists. This bootstrap commit lands without hook enforcement by explicit user authorization; the reviewed hook adapter is restored immediately after, and `superman comments record` records the G13 baseline before any further commit. Ticket 11 owns turning every G1-G13 outcome green on a clean head.

Remaining human-only acts are unchanged in the table above: the HTTPS push remote and the App installation coverage for r3dlex/opencode-agy-agent.
