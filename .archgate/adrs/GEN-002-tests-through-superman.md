---
id: GEN-002
title: Run tests and change-scoped gates only through superman gate
domain: general
rules: true
files: [".github/workflows/*.yml", ".github/workflows/*.yaml"]
---

Source: docs/adr/0002-tests-through-superman.md

## Context

Enforce the local adoption decision in `docs/adr/0002-tests-through-superman.md` using domain vocabulary from `GLOSSARY.md`.

## Decision

Workflow `run:` steps must not invoke direct test runners, linters, mutation tools, or direct deno test/task/run commands instead of `superman gate`.
Using `--affected` requires a scheduled, enabled `superman gate nightly` job without `--affected`.

## Compliance and Enforcement

Rules `tests-only-through-superman` and `nightly-full-run` inspect `.github/workflows/*.yml` and `.github/workflows/*.yaml`.

### Ticket 11 review addendum (readYAML comparison)

Ticket 11 reviewed the generated line parser against `RuleContext.readYAML`. readYAML returns position-free parsed values (rules.d.ts `ReadYamlResult` carries no line or column information), while every violation these rules report carries `file` and `line`. A readYAML-based rewrite cannot produce the required line-accurate reports without a second positional pass, which is what the line parser is; the shell segment splitting is orthogonal to YAML parsing. The review found no dead constants (every declared regex is used). Decision: justified through the spec flow (spec.md ticket 11 adoption decisions); the line-accurate parser stays.
