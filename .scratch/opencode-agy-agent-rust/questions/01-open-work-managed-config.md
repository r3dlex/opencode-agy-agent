# Open Work v2 managed plugin configuration

**Type:** research

**Status:** claimed

**Blocked by:** none

Which supported configuration path can inject opencode-agy-agent into Open Work’s generated v2 engine config: a user-level local override, a workspace override, or an org/cloud managed policy entry?

## Evidence

- Open Work 0.18.83 bundles opencode2 2.4.6 and generates the v2 config.
- Project config can be disabled, and the only verified additional-plugin merge found so far is managedConfig.plugins from org/cloud policy.
- Connect pairing links clients to local or cloud transport; it does not inject a provider plugin.
- This build embeds only a development Connect verification key.

The answer must name the supported path, required app version or policy, and a local verification method that does not expose credentials. Until then ticket 18 remains blocked.
