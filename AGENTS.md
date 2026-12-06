# AGENTS.md

The single source of truth for every AI agent in this repository. `CLAUDE.md` and `GEMINI.md` are symlinks to this file. Tool-neutral rules live in `.agents/rules/`, linked as `.claude/rules` and `.agent/rules`.

## Read first
1. `docs/PRD.md`: behavior. Do not invent behavior it does not describe. Ask, or mark an assumption in the PRD.
2. `docs/SDD.md`: structure, data model, interfaces and the invariants (INV-*) the verification layer checks.
3. `docs/TSD.md`: gates and their configuration. Section 11 maps every rule to its mechanism.
4. `docs/DESIGN.md`: tokens, components and states.

## Current phase
Phases 1–4 are done. Phase 5 is repository cleanup and go-live readiness; a gate that exists is the rule. Rules no gate covers stay in `.agents/rules/`.

## Tooling config
Prettier settings live in `package.json` under `prettier`. Shared gate configs live under `tools/config/` (`dependency-cruiser.cjs`, `commitlint.config.mjs`, `knip.json`). ESLint, Stylelint, Vitest, and Playwright configs stay at the repository root because those tools discover them there by convention.

## Commands
- `pnpm gate`: every required job, in CI order. Run it before opening a pull request.
- `pnpm gate:fast`: types, lint, structure and unit tests. The pre-push hook runs it.
- `pnpm tokens`: regenerate `src/web/design-system/tokens` from `design/tokens.json`.

## Structure
- `src/core`: pure domain logic. Imports nothing from `src/web` and no framework or I/O package.
- `src/web`: Next.js, React, CSS, adapters. Imports `src/core` only through `@kui/core/<module>`.
- `src/web/features/<feature>`: one folder per user-visible feature. Features never import each other. `src/web/app` is the only place they meet.
- Shared UI goes to `src/web/design-system`. Shared logic goes to `src/core`.

## Rules
- `.agents/rules/workflow.md`: branches, ownership, commits, pull requests.
- `.agents/rules/code.md`: code rules that no gate covers yet, or that need judgment.
- `.agents/rules/verify.md`: the verification layer's checklist and output.
- `.agents/rules/reporting.md`: how to report work and corrections.

## Documents
The PRD, SDD, TSD and DESIGN.md are the only documents. Do not create other markdown files unless a deliverable explicitly requires one. When behavior, structure or tooling changes, update the matching document and its changelog in the same pull request.
