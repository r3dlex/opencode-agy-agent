# Coding standards for review

Review behavior at the approved public seams. Require a red result before each behavior fix and a green result on the same seam afterward. Compilation alone is not parity.

## Runtime and trust

- Permission responses select only an exact authorized outcome. Missing reject options produce refusal or cancellation, never an arbitrary fallback.
- Tool ownership uses structured session, server, tool and call identifiers. Serialized substring matching is not identity proof.
- One session has one serialized owner and one event consumer. Entry creation, late calls, cancellation and recovery have bounded waits and explicit ownership.
- Credentials remain inside agy. Diagnostics redact credentials, account identifiers, permission parameters and message bodies at the write seam.
- Every child is contained before its first protocol byte. Replacement waits for confirmed teardown.
- Checkpoint transitions preserve ownership and monotonic state. Blind cross-process writes and count regression are review findings.
- Runtime generations drain explicitly; stale generations cannot close or remove their successors.

## Identity and hosts

- The display name is Antigravity Rust. Provider ID agy-agent, package ID opencode-agy-agent and existing storage namespaces remain stable without a migration spec.
- Open Work support targets v2. Connect pairing alone does not prove plugin loading or provider usability.
- Static evidence does not prove Open Work injection, sandbox permissions, browser sign-in, keyring access or Connect use.

## Conversion and evidence

- Crabify conversion requires an approved requirements ledger, behavioral capture, differential and fuzz evidence, and a receipt per converted unit naming untested behavior.
- Archgate proves structure only. Rule changes include red and green fixtures executed through the real Archgate CLI as well as focused unit fixtures.
- Runtime tests prove interleaving, permission refusal, redaction coverage, credential transitions and containment behavior.
- Dependency upgrades are reviewed and tested. Advisory checks run deterministically; blind npm audit fix is not a change strategy.
- Evidence names the exact head and public seam. Dirty-tree diagnostics are not clean-head proof, and inaccessible evidence is recorded rather than inferred.
