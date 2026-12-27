---
id: GEN-003
title: Runtime adapters own process, persistence and provider identity
domain: general
rules: true
files: ["src/**/*.js", "package.json"]
---

Source: docs/adr/0003-runtime-adapter-ownership.md

## Context

Process creation, persistent writes and provider identity are trust-sensitive crossings. Their locations must remain explicit while the runtime moves toward Rust.

## Decision

JavaScript child-process calls stay in the ACP and usage adapters. Persistent set and remove calls stay in the session and catalog adapters. The package name remains opencode-agy-agent and the provider ID remains agy-agent.

## Compliance and Enforcement

Rule spawn-funneled inspects JavaScript AST call expressions. Rule storage-funneled inspects persistent set and remove calls. Rule stable-provider-identity reads the package manifest and shared provider identifier. Each has red and green fixtures in the working-tree architecture rule test; ticket 11 owns their committed fixtures and the remaining rule coverage.
