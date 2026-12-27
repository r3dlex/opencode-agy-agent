# 18: Open Work v2 and Connect compatibility

**What to build:** The AGI plugin loads and runs in Open Work's v2 engine, and an Open Work Connect client can use the provider through that engine with explicit permissions.

**Blocked by:** spec/opencode-agy-agent-rust, 10, 11

**Status:** blocked

**Kind:** behavior

## Acceptance criteria

- [ ] A compatibility matrix targets Open Work v2 with opencode2 2.4.6 or newer and records v1 as unsupported.
- [ ] A verified user or managed-config plugin-injection path loads the plugin without credentials in the repository; if no path exists, the ticket remains blocked with upstream evidence.
- [ ] Registration and streaming tests pass in the actual Open Work v2 engine, and spawn, storage, browser sign-in and keyring permissions are explicit and tested.
- [ ] A paired Open Work Connect client uses Antigravity Rust through the engine; transport pairing alone is not accepted, and a development key is not production evidence.
- [ ] Host restrictions produce actionable guidance and never silently fall back to an uncontained or unpermissioned runtime.
