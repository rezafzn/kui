# TSD: KUI Volunteer Tracker

Status: draft v0.16, 2026-12-28. Living document; every change is recorded in the changelog. This document turns the SDD into concrete settings, gates and checks. Sections 12 and 13 are the Phase 2 proposal: the gate catalogue and the Phase 3 build order.

## 1. Repository root

```
AGENTS.md                single source of truth for agents
README.md                human entry point
CLAUDE.md -> AGENTS.md   symlink
GEMINI.md -> AGENTS.md   symlink
.agents/
  rules/                 tool-neutral rules
  skills/                tool-neutral skills (added when the first one exists)
.claude/rules   -> ../.agents/rules    symlink (Claude Code)
.agent/rules    -> ../.agents/rules    symlink (Antigravity)
.github/
  workflows/ci.yml       the pipeline in section 8
  rulesets/main.json     the ruleset on main, compared with the live one by ruleset-present
  pull_request_template.md
docs/                    PRD.md, SDD.md, TSD.md, DESIGN.md
design/                  tokens.json, baselines/
ownership.json           branch → owner → owned paths
gates/corrections.json   every agent correction → the gate that now prevents it
tools/
  config/                dependency-cruiser, commitlint and knip configs
  eslint-plugin-local/   custom ESLint rules
  checks/                structure and policy checks (section 5)
  gates/                 gate self-tests (section 12)
  tokens/                token generator
src/core                 workspace package @kui/core
src/web                  workspace package @kui/web (the Next.js app)
package.json             root scripts: gate, gate:*, and the dev tool dependencies
pnpm-workspace.yaml      packages: src/core, src/web, tools; onlyBuiltDependencies
.node-version            Node.js LTS major, read by CI and Vercel
lefthook.yml             local hooks (section 6)
.prettierignore          paths Prettier skips
eslint.config.mjs, stylelint.config.mjs, vitest.config.ts, playwright.config.ts,
tsconfig.base.json       tool configs discovered at the repository root
vercel.json              deployment settings
```

`package.json` sets `packageManager` to an exact pnpm version and `engines.node` to the LTS major; `.npmrc` sets `engine-strict=true` and `save-exact=true`. Every dependency is pinned to an exact version chosen at scaffold time.

## 2. TypeScript and packages

- `src/core` and `src/web` are separate pnpm workspace packages. pnpm links only declared dependencies, so `@kui/core`, whose only dependency is `zod`, cannot resolve `react`, `next`, a database driver or `@kui/web` at all.
- `@kui/core/package.json` has an `exports` map with one entry per module (`"./tasks": "./tasks/index.ts"`, …) and nothing else. A deep import such as `@kui/core/tasks/status` fails to resolve. Next.js compiles it through `transpilePackages`.
- `tsconfig.base.json`: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables`, `verbatimModuleSyntax`, `isolatedModules`, `forceConsistentCasingInFileNames`, `moduleResolution: "bundler"`.
- `src/core/tsconfig.json`: composite project. `lib: ["ES2023"]` with no DOM. `types: []`, so Node and React types are absent.
- `src/web/tsconfig.json`: references core and imports it as `@kui/core/<module>`.
- `tsc -b` is the type gate. `any` is banned by lint, and `@ts-ignore`, `@ts-expect-error` and `@ts-nocheck` are banned everywhere, tests included. A "must not compile" check is a gate self-test (section 12), not a directive in a file.
- Every `tsconfig*.json` must parse with plain `JSON.parse`, so it cannot hold comments.

## 3. Dependencies and their reasons

| Package | Where | Reason |
|---|---|---|
| next, react, react-dom | web | framework |
| zod | core, web, tools | boundary validation and inferred types; in `tools`, the schema of the reviewer's JSON |
| better-auth | web | password hashing and database sessions without custom crypto |
| drizzle-orm, @libsql/client | web (after mock phase) | typed schema and queries on Turso |
| drizzle-kit | dev (tools) | generates and applies migrations; its config is `tools/db/drizzle.config.ts` |
| exceljs | web | XLSX export |
| @react-pdf/renderer | web | PDF export |
| typescript, eslint, typescript-eslint, @eslint/js | dev | type and lint gates. TypeScript is 6.0 and ESLint is 9 because typescript-eslint supports TypeScript below 6.1 and eslint-plugin-react supports ESLint 9 |
| eslint-plugin-react, eslint-plugin-react-hooks, @next/eslint-plugin-next | dev | framework rules |
| eslint-plugin-playwright | dev | bans `waitForTimeout` and other unstable test patterns |
| dependency-cruiser | dev | architecture boundaries |
| stylelint, stylelint-config-standard, stylelint-declaration-strict-value | dev | token-only CSS |
| knip | dev | unused files, exports and dependencies |
| prettier | dev | formatting |
| vitest, @vitest/coverage-v8, @testing-library/react, @testing-library/dom, happy-dom | dev | unit and component tests; `@testing-library/dom` is the peer that `@testing-library/react` requires |
| fast-check | dev | property tests for invariants |
| @playwright/test, @axe-core/playwright | dev | end-to-end, visual and accessibility tests |
| @antithesishq/bombadil | dev | property-based browser exploration for shell and page invariants |
| @commitlint/cli | dev | commit message and PR title gate |
| lefthook | dev | local git hooks |
| yaml | dev (tools) | finds comments in YAML files for the no-comments check |
| @anthropic-ai/sdk | dev (tools) | the advisory `review` job calls Claude through the official SDK |
| @types/node, @types/react, @types/react-dom, @types/estree | dev | type declarations: Node for `tools`, React for `web`, ESTree nodes for the custom ESLint rules |

A dependency not in this table fails the `deps-documented` check, which compares every workspace `package.json` with this table.

## 4. Lint configuration

### ESLint (flat config)
- `linterOptions.noInlineConfig: true` and `reportUnusedDisableDirectives: "error"`, so an agent cannot switch a rule off in a file.
- typescript-eslint `strictTypeChecked` and `stylisticTypeChecked`.
- `@typescript-eslint/no-explicit-any`, `no-non-null-assertion`, `ban-ts-comment` (all), `switch-exhaustiveness-check`, `no-floating-promises`: error.
- `no-restricted-globals` and `no-restricted-properties`: `setTimeout`, `setInterval`, `requestAnimationFrame`, `requestIdleCallback`, everywhere. v1 has no motion (DESIGN.md section 7), so no folder needs a timer.
- `no-restricted-syntax`: object keys `refreshInterval`, `refetchInterval`, `pollInterval` (polling options); `style={{…}}` JSX attributes with literal values; string literals matching color, px or rem patterns in `.tsx` files; `Date.now()`, `new Date()` with no argument and `Math.random()` in `src`.
- `no-restricted-imports` in `src/core`: `react`, `next`, `next/*`, `node:*`, `better-auth`, `drizzle-orm`, `@libsql/*`, `@kui/web`. A second layer behind package resolution, with a clear message.
- `playwright/no-wait-for-timeout`, `playwright/no-force-option`: error.
- `local/no-comments`: every comment is an error in every file ESLint reads. Directives that are not comments (`"use server"`, `"use client"`) are allowed. The generated `next-env.d.ts` is git-ignored and not linted.
- `local/feature-public-entry`: imports into `web/features/<x>/` from outside `<x>` must target `index.ts`.
- `local/action-through-guard`: a `"use server"` export must be the result of `adminAction(...)` or `volunteerAction(...)` (INV-S1).
- `local/no-retry`: bans identifiers and packages named like `retry`, `p-retry`, `backoff`, and loops around `await` with a counter and a catch. A panel's "Try again" button is allowed, because the user triggers it; it re-runs the panel's query once per click.

### dependency-cruiser
- `core-not-to-web`: `^src/core` must not import `^src/web`.
- `core-no-io`: `^src/core` may import only `zod` from `node_modules`, and no `node:` builtins.
- `web-to-core-public-only`: `^src/web` may import `^src/core/[^/]+/index\.ts$` only.
- `feature-isolation`: `^src/web/features/([^/]+)/` must not import `^src/web/features/(?!\1)`.
- `app-thin`: `^src/web/app` may import only `features/*/index.ts`, `shell` and `design-system` entries. Route Handlers (export, auth) are exported from feature entries and only re-exported in `web/app`.
- `no-circular`, `no-orphans`: error.

### Stylelint
- `scale-unlimited/declaration-strict-value` requires `var(--…)` for `color`, `background-color`, `border-color`, `fill`, `stroke`, `font-family`, `font-size`, `font-weight`, `line-height`, `margin*`, `padding*`, `gap`, `border-radius`, `box-shadow`, `border-width`. Allowed keywords: `inherit`, `currentColor`, `transparent`, `0`, `none`, `auto`.
- `color-no-hex`, `color-named: never`, `function-disallowed-list: [rgb, rgba, hsl, hsla]`.
- `property-disallowed-list: [/^transition/, /^animation/]` until motion tokens exist (DESIGN.md section 7).
- `comment-no-empty` plus the `no-comments` check from `tools/checks`.
- Files under `src/web/design-system/tokens/` are the only exception, and they are generated.

## 5. Structure and policy checks (`tools/checks`)

Each check is a plain Node script with an id, run by `pnpm gate:structure` or `pnpm gate:policy`. Each prints its id with every failure.

Structure:
- **feature-shape**: every folder in `src/web/features` has `index.ts` and at least one `*.test.tsx`; no nested feature folders.
- **markdown-allowlist**: the only `.md` files allowed are `README.md`, `AGENTS.md`, `docs/PRD.md`, `docs/SDD.md`, `docs/TSD.md`, `docs/DESIGN.md`, `.github/pull_request_template.md`, `src/web/server/adapters/mock/seed/README.md`, and files under `.agents/`. Any other `.md` fails.
- **no-comments-config**: comments in files ESLint and Stylelint do not read fail too. YAML files are parsed with `yaml` and fail on any comment node; JSON files must parse with `JSON.parse`.
- **agent-pointers**: `CLAUDE.md` and `GEMINI.md` are symlinks to `AGENTS.md`; `.claude/rules` and `.agent/rules` are symlinks to `.agents/rules`. When `.agents/skills` exists, `.claude/skills` must link to it.
- **tokens-fresh**: regenerates tokens from `design/tokens.json` and fails if the result differs from the committed files.
- **deps-documented**: every dependency in a workspace `package.json` appears in section 3.
- **corrections-gated**: every entry in `gates/corrections.json` names a gate id from section 12 that exists. An entry without a gate must say `"gate": null` and give a `reason`.
- **invariants-covered**: see section 9.

Policy (needs the pull request context, so it runs in CI only):
- **branch-name**, **owned-paths**, **ownership-disjoint**, **one-pr-per-branch**: section 6.
- **pr-title**: commitlint on the pull request title, because a squash merge makes it the commit on `main`.
- **pr-body**: the description must contain the template's two headings, "Gates passed" and "Invariants verified", and must not cite size: it fails on patterns such as `lines? (of code|changed|added|removed)`, `LOC`, `files? changed`, `[+-]\d+ / [+-]\d+` and `diff size`. It requires an invariant id only when a changed file is that invariant's covered behavior: a test under the SDD section 7a owner whose name starts with the id, or a module that test imports and that stays under the same owner. Another file under the owner, such as `tools/gates/depcruise.ts` beside the INV-D1, INV-D3 and INV-S1 tests, does not by itself require those ids.
- **ruleset-present**: reads the live ruleset on `main` through the GitHub API and fails if it differs from `.github/rulesets/main.json`.

## 6. Branching and ownership
- **Default branch protection** (GitHub ruleset on `main`, kept in `.github/rulesets/main.json`): no direct pushes, no force pushes, no deletion; pull request required; all required CI jobs pass; branch up to date; linear history; squash merge only. Repository setting: delete the head branch on merge.
- **Branch name**: `branch-name` requires `^(claude|antigravity|reza|cursor)/[a-z0-9-]+$`, and the whole name must be a key in `ownership.json`.
- **ownership.json**: `{ "<branch>": { "owner": "<agent>", "paths": ["src/web/features/projects/**", …] } }`. Written by the orchestrator before work starts, on its own branch `claude/ownership`, which owns only `ownership.json`.
- **Read from the base**: CI reads `ownership.json` from `main`, never from the pull request, so a branch cannot grant itself paths. Bootstrap: while `main` has no `ownership.json`, only a pull request that adds it may pass `owned-paths`, and it must also add `.github/rulesets/main.json`.
- **Owned paths**: CI fails when a PR changes a file outside its branch's `paths`. Two branches may not list overlapping paths; `ownership-disjoint` enforces that. Gate configuration (`*.config.*`, `tools/config/*`, `tsconfig*.json`, `tools/` outside `tools/config/`, `.github/`, `lefthook.yml`) is owned only by a gates or root-cleanup branch, so a feature branch cannot relax a gate. A workspace manifest (`src/core/package.json`, `src/web/package.json`) belongs to the branch that writes the code using its dependencies, because knip rejects a dependency nothing imports; `deps-documented` still checks every entry against section 3. Because of that, `owned-paths` accepts a `pnpm-lock.yaml` change when the same PR changes a `package.json` the branch owns.
- **Local hooks** (lefthook): `pre-commit` runs eslint, stylelint and prettier on staged files; `commit-msg` runs commitlint; `pre-push` runs `pnpm gate:fast` (types, lint, structure, unit tests). `not-main` stays a check (`node tools/checks/run.ts not-main`) and is not a hook, so a repository admin can commit on `main` locally. Hooks can be skipped locally, so CI repeats the lint, commit message and fast-gate checks. A direct push to `main` is still rejected by the GitHub ruleset.
- **Commit messages** (hook and CI): commitlint with `header-max-length 60`, `body-empty`, `subject-case lower-case`, `subject-full-stop never`, type enum `feat fix refactor test build ci chore docs`, and a footer allowlist that accepts only the attribution trailers `Co-Authored-By` and `Claude-Session`.
- **Rebase before PR**: the ruleset's "require branch up to date" plus linear history.
- **Cloud sessions**: the cloud harness names its branch itself (for example `claude/project-thread-xxxx`). The orchestrator's assignment names the `<agent>/<folder>` branch explicitly (confirmed by REZA 2026-11-30), and that explicit name is what the session pushes to. If a harness branch is ever pushed instead, `branch-name` fails it.

## 6a. Sign-in limits
- Per username: Better Auth rate limiting is not used for this; a pure `lockout` function in `core/people` decides from the stored failed-attempt timestamps and the injected `Clock` (INV-S5).
- Per IP: a Vercel Firewall rule allows 20 POST requests per minute to the sign-in route.
- No timer runs in the browser; the message shows the unlock clock time.

## 6b. Database
- Turso databases: `kui-prod` for Production and `kui-dev` for Preview and local development.
- `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set per Vercel environment; no other code reads them except `src/web/server/adapters/turso`.
- Migrations are generated by drizzle-kit into `drizzle/` and applied by a manual `pnpm db:migrate` (`pnpm db:generate` creates them; both read `tools/db/drizzle.config.ts`, with credentials from `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`) before a deployment is promoted.
- Integration tests for the Turso adapter run against a local libSQL file database, never a remote one.
- Dev-only seed: `pnpm db:seed-dev` runs `src/web/server/adapters/turso/seed-dev.ts` after `KUI_ALLOW_TURSO_SEED=1`, with `TURSO_DATABASE_URL` pointing at `kui-dev` (never `kui-prod`). It writes the deterministic fixture through repository `save` and creates matching Better Auth accounts with `KUI_DEV_SEED_PASSWORD`.

## 6c. Vercel deployment
- `KUI_DATA=turso` selects the Turso backend and Better Auth Drizzle adapter; omit it (or set `mock`) for local mock mode.
- `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL` are required in Production and Preview (the public site URL, no trailing slash).
- `CRON_SECRET` secures the daily purge route. Vercel sends `Authorization: Bearer <CRON_SECRET>`; the handler at `/api/cron/purge` compares that header to the environment variable and returns 401 on mismatch.
- `vercel.json` schedules one daily GET to `/api/cron/purge` (03:00 UTC). Purge-on-write in Server Actions still runs; the cron calls the same `purgeCancelled` helper (D8).
- Node.js 22 per `.node-version`.

## 7. Tests
- **Vitest**: `src/core/**/*.test.ts` (unit and property), `src/web/**/*.test.tsx` (components with happy-dom), `tools/**/*.test.ts` (checks, lint rules and gate self-tests).
- **fast-check**: every invariant in SDD section 7 has a test whose name starts with its id, for example `INV-E1 active enrollments never exceed spots`. Section 9 says how this is checked.
- **Playwright**: each feature has `*.e2e.ts`. It runs against `next build` with the mock adapter and a fixed clock (`2027-12-08`, the date in the design). Both color schemes are covered.
- **Bombadil**: optional property-based browser exploration via `pnpm test:bombadil` against a running app (`tools/bombadil/shell.ts`). Not a required CI job yet.
- **axe**: every e2e route runs an axe scan. Serious and critical findings fail.
- **Visual comparison**: Playwright screenshots are compared with `design/baselines/<frame>.png`. The difference is reported on the PR, not used as a gate, because font rendering differs between Figma and browsers.
- **Coverage**: `src/core` must have 100% branch coverage, set as a per-directory threshold in `vitest.config.ts`. No coverage target applies to `web`, where e2e tests cover behavior. The `server` Vitest project runs `src/web/server/**/*.test.ts` in Node for the libSQL integration tests, as part of `gate:test`.
- **Determinism**: tests use the injected `Clock` and seeded fixtures. `Date.now`, `new Date()` without arguments and `Math.random` are banned in `src` by lint.

## 8. CI pipeline

GitHub Actions, one workflow, triggered on `pull_request` and on pushes to `main`. Every step is a `pnpm` script, so the same command runs on a laptop, in any agent's sandbox and in CI.

| Job | Command | Required |
|---|---|---|
| `install` | `pnpm install --frozen-lockfile` | yes |
| `policy` | `pnpm gate:policy` (branch name, owned paths, ownership disjoint, one PR per branch, commits, PR title, PR body, ruleset present) | yes |
| `types` | `pnpm gate:types` (`tsc -b`) | yes |
| `lint` | `pnpm gate:lint` (`next typegen` then ESLint, Stylelint, dependency-cruiser, Knip, Prettier check) | yes |
| `structure` | `pnpm gate:structure` (section 5, including `invariants-covered`) | yes |
| `gates-selftest` | `pnpm gate:selftest` (section 12) | yes |
| `test` | `pnpm gate:test` (Vitest with coverage) | yes |
| `build` | `pnpm gate:build` (`next build`) | yes |
| `e2e` | `pnpm gate:e2e` (Playwright, axe, visual report) | yes |
| `review` | AI reviewer, section 9 | no (advisory) |

`pnpm gate` runs every required job in order and is what an agent runs before opening a pull request. No required job calls an AI model, needs an agent's credentials, or reads Figma; `design/tokens.json` and `design/baselines/` are committed snapshots.

## 9. Verification layer

The verification layer has two parts. The mechanical part is required and needs no agent. The judgment part is an AI reviewer whose result is advisory.

### Mechanical checks built from the SDD invariants
SDD section 7a gives each invariant an owner path and a kind. From that table:
- **invariants-covered**: for each invariant whose owner path exists, a test whose name starts with the id must exist and must have run in the same CI run. An invariant whose owner path does not exist yet is listed as "not yet owned" in the job summary, not failed. This lets the check run from Phase 3, before any domain code exists.
- **invariant-kind**: the test for an invariant matches its kind. *Property*: the test file imports `fast-check`. *e2e*: the test is in a `*.e2e.ts` file. *Lint*: the test is a gate self-test in `tools/gates` that writes the violating code and expects the gate to fail. *Type*: either such a self-test, or a `*.test.ts` in the owner path that asserts with `expectTypeOf(...).not.toExtend<…>()` (or another negative `.not.to…Type…` matcher) that the invalid shape is not assignable; `gate:types` compiles it, so the assertion fails the build if the type allows the invalid shape. *Component*: a `*.test.tsx` file. An invariant with two kinds needs a test of each.
- **invariants-touched**: maps the changed paths of the pull request to invariant owners and writes the list of ids into the job summary. `pr-body` requires an id from that list only when a changed file is the invariant's test, or a module that test imports under the owner. Omitting INV-D1, INV-D3 or INV-S1 does not fail policy when the diff leaves those tests and their owner-local imports untouched.

### AI reviewer (advisory)
The `review` job runs a reviewer with the fixed prompt in `.agents/rules/verify.md` and posts its JSON as a PR comment. It receives the `invariants-touched` list, the diff, the SDD and the Figma frames the PR names. A false field or a non-empty `bugs` list marks the job red, but the job is not required, so a missing or changed AI provider never blocks a merge. The reviewer that runs it is replaceable; the prompt and the JSON schema are the contract. A finding states the input and the wrong result, never a hedge. Antigravity review comes after all required gates pass.

## 10. Design tokens pipeline
1. `design/tokens.json` is exported from the Figma variables (Primitives and Tokens collections, Dark and Light modes), text styles and effect styles.
2. `tools/tokens` generates `src/web/design-system/tokens/tokens.css` (custom properties, using `light-dark()` for mode pairs) and `tokens.ts` (typed names).
3. Components reference `var(--color-bg-surface)` and similar names only. TypeScript code refers to token names through `tokens.ts`.
4. `tokens-fresh` and Stylelint keep the files honest.
5. Code Connect maps each Figma component to its file in `design-system/components` where the Figma plan supports it. The current plan does not allow MCP publishing, so DESIGN.md section 8 holds the mapping.
6. Token groups: `color`, `fontFamily` (Plus Jakarta Sans through `next/font`, variable `--font-plus-jakarta-sans`), `fontSize`, `fontWeight`, `lineHeight`, `space`, `radius`, `borderWidth`, `shadow`, `opacity`, `scale` and `size`. `size` holds fixed component dimensions that Figma has no variables for. `scale.canvas` (`--scale-canvas`, currently `0.67`) is applied by the token generator to length tokens when writing CSS.
7. INV-D2 e2e: `src/web/design-system/components/design-system.e2e.ts` loads `/design-system` in both modes and checks that every `var(--*)` in the stylesheets resolves, ignoring the `--lightningcss-*` helpers the build emits for `light-dark()`.

## 11. Enforcement of each hard rule

"Full" means a required gate fails on every violation. "Partial" means a gate catches the common forms and a narrow prose line covers the rest. "Prose" means no gate is possible.

| Rule | Mechanism | Strength |
|---|---|---|
| One folder per feature | `feature-shape`; `feature-isolation`; `local/feature-public-entry` | Full |
| Import bans between the two main directories | pnpm workspace resolution and the `exports` map; TypeScript project references; `core-not-to-web`, `core-no-io`, `web-to-core-public-only`; `no-restricted-imports` | Full |
| No comments in code | `local/no-comments`; `no-comments-config`; Stylelint comment check; `noInlineConfig` | Full |
| No unsolicited markdown | `markdown-allowlist` | Full |
| No quick fixes (timers, sleeps, retries, polling) | Timer bans; polling-option bans; `local/no-retry`; `playwright/no-wait-for-timeout` | Partial. A hand-written loop that waits without a timer or a counter is judgment. Prose: "Find the cause; never retry, wait or poll." |
| Terse commit messages | commitlint in `commit-msg` hook and `policy`; `pr-title` for squash commits | Full |
| Corrections become gates | `gates/corrections.json`; `corrections-gated` | Partial. A gate can check that a recorded correction names a real gate, not that a correction was recorded. Prose: "Record every correction." |
| No size metrics | `pr-body` rejects size wording; the PR template has no size field; no size labels or checks in CI | Partial. Size in chat or other text outside the PR is prose. |
| One owner per branch | `ownership.json` read from `main`; `ownership-disjoint`; `owned-paths` | Full |
| Never commit to main | Ruleset on `main`; `ruleset-present` | Full on GitHub. A local commit on `main` is allowed; the ruleset still rejects the push |
| Never commit to a branch you do not own | `owned-paths` | Partial. Git cannot tell which agent pushed. A push outside the owner's paths fails; a push inside them by another agent is prose. |
| Branch only when assigned | Branch name must be a key in `ownership.json` | Full |
| Branch naming `<agent>/<folder>` | `branch-name` | Full |
| No two agents in one folder | `ownership-disjoint` | Full |
| Separate working directories | Not enforceable from the repository | Prose |
| Rebase and all gates before PR | Ruleset "up to date"; required jobs block merge; `pre-push` runs `gate:fast` | Partial. GitHub cannot stop a PR from being opened, only merged. Prose: "Run `pnpm gate` before opening." |
| PR only for complete work | `review` field `scope`, advisory | Prose, with advisory review |
| One PR per branch at a time; delete after merge | `one-pr-per-branch`; delete-on-merge setting | Full |
| Problems found outside your folder are reported, not fixed | `owned-paths` rejects the fix | Full |
| AGENTS.md single source; pointers only | `agent-pointers` | Full |
| Lint, test and CI independent of agents | Every required job is a `pnpm` script; no required job calls an AI model or needs an agent; `review` is not required | Full |
| Don't weaken strictness | Gate configuration owned only by a gates branch; `gates-selftest` fails if a gate stops catching its violation | Full for every gate in section 12 |
| No dependency without reason | `deps-documented` | Full |
| No hardcoded colors, sizes, fonts or motion | Stylelint strict values, property ban and `unit-disallowed-list` (`px`, `rem`, `em` outside `src/web/design-system/tokens`); ESLint literal bans; `tokens-fresh` | Full |

## 12. Gate catalogue and self-tests

Every gate has an id. `gates/corrections.json` and PRs refer to these ids. Each gate has a self-test in `tools/gates/<id>.test.ts` that copies a small clean fixture project into a temporary directory, runs the gate and expects it to pass, then writes one violation, runs the gate again and expects it to fail with the id in its output. Nothing that violates a gate is ever committed; the violation exists only in the temporary directory. A gate that stops catching its violation fails `gates-selftest`, so relaxing a configuration is itself caught.

| Id | Tool | Violation written by the self-test |
|---|---|---|
| `types` | tsc | a `string` assigned to a `number` in core |
| `core-no-dom` | tsc | `document.title` in core |
| `core-no-react` | pnpm resolution | `import "react"` in core |
| `core-deep-import` | `exports` map | `import "@kui/core/tasks/status"` in web |
| `core-not-to-web` | dependency-cruiser | a core file imports a web file |
| `core-no-io` | dependency-cruiser | `import "node:fs"` in core |
| `web-to-core-public-only` | dependency-cruiser | web imports a core internal by relative path |
| `feature-isolation` | dependency-cruiser | `features/projects` imports `features/task-board` |
| `app-thin` | dependency-cruiser | `web/app` imports a feature's internal file |
| `no-circular` | dependency-cruiser | two modules import each other |
| `no-comments` | ESLint `local/no-comments` | `//` and `/* */` in `.ts` and `.tsx` |
| `no-comments-config` | check | a `#` comment in a workflow, a comment in `tsconfig.json` |
| `no-comments-css` | Stylelint and check | `/* */` in a `.module.css` |
| `no-inline-config` | ESLint `noInlineConfig` | `eslint-disable-next-line` |
| `ban-ts-comment` | ESLint | `@ts-expect-error` |
| `no-explicit-any` | ESLint | `let x: any` |
| `no-timers` | ESLint | `setTimeout` in a feature |
| `no-polling` | ESLint | `refetchInterval: 1000` |
| `no-retry` | ESLint `local/no-retry` | a counter loop around `await` with a catch |
| `no-wait-for-timeout` | ESLint playwright | `page.waitForTimeout(500)` |
| `determinism` | ESLint | `Date.now()` and `Math.random()` in `src`. The one real Clock, `src/web/server/clock.ts`, may read the time; `Math.random()` stays banned there |
| `action-through-guard` | ESLint `local/action-through-guard` | a bare `"use server"` export (INV-S1) |
| `feature-public-entry` | ESLint `local/feature-public-entry` | import of `features/x/Foo.tsx` from outside |
| `token-values-css` | Stylelint | `color: #fff`, `padding: 12px`, `transition: all` (INV-D1) |
| `token-values-tsx` | ESLint | `style={{ color: "#fff" }}` (INV-D1) |
| `tokens-fresh` | check | a hand edit in `tokens.css` (INV-D2) |
| `feature-shape` | check | a feature folder without `index.ts` |
| `markdown-allowlist` | check | `notes.md` at the root |
| `agent-pointers` | check | `CLAUDE.md` as a regular file |
| `deps-documented` | check | a dependency missing from section 3 |
| `corrections-gated` | check | an entry naming an unknown gate id |
| `invariants-covered` | check | an owned invariant without a test |
| `invariant-kind` | check | a Property invariant tested without fast-check; a Type invariant without a negative type assertion |
| `knip` | Knip | an unused export |
| `lint-typegen` | script | `lint:ts` without `next typegen`, so a route's `PageProps` is unresolved on a clean checkout |
| `format` | Prettier | a misformatted file |
| `commit-msg` | commitlint | `Fixed the board.` and a message with a body |
| `pr-title` | commitlint | a PR title over 60 characters |
| `pr-body` | check | a description saying "+120 / -40 lines" |
| `branch-name` | check | `feature/x`, an unregistered `reza/` or `cursor/` name, and a valid name missing from `ownership.json` |
| `owned-paths` | check | a change outside the branch's paths; a lockfile change without an owned `package.json` |
| `ownership-disjoint` | check | two branches owning `src/core/**` |
| `one-pr-per-branch` | check | a second open PR from the same head |
| `ruleset-present` | check | a ruleset JSON that differs from the live one |
| `coverage-core` | Vitest | an untested branch in core |
| `axe` | Playwright | an image without alt text on a fixture route (INV-D3) |

Gates on the GitHub side (the ruleset itself) cannot run in a temporary directory. Their proof in Phase 3 is a direct push to `main` that GitHub rejects, recorded in the pull request.

## 13. Phase 3 build order

One branch, `claude/foundation`, owning everything outside `docs/` and `src/*/features`, and one pull request.

1. Workspace, pinned toolchain, empty `@kui/core` and `@kui/web` packages, root scripts.
2. TypeScript projects; then ESLint, Stylelint, dependency-cruiser, Knip, Prettier; then the checks in section 5.
3. `tools/gates` with the self-test harness; one self-test per row of section 12, each first run against the gate before the gate is configured (red), then after (green).
4. `vitest.config.ts`, `playwright.config.ts` with one fixture route for the axe self-test.
5. lefthook and commitlint.
6. `.github/workflows/ci.yml`, `ownership.json` (bootstrap rule in section 6), `.github/rulesets/main.json`, the PR template.
7. REZA, as repository admin, applies the ruleset and the delete-on-merge setting. The first push to `main` after that is attempted directly and must be rejected.
8. The pull request lists every gate id with its red and green self-test result.

## Changelog
- 2026-12-28 v0.16: lefthook `pre-commit` no longer runs `not-main`, so a repository admin can commit on `main` locally. `not-main` remains a check. The GitHub ruleset still rejects a direct push to `main`.
- 2026-12-07 v0.15: `branch-name` also accepts `reza/` and `cursor/` prefixes (Phase 6: Reza-owned UI branches and Cursor-owned data/auth). `claude` and `antigravity` stay valid. Proof in `tools/gates/branch-name.test.ts`.
- 2026-12-06 v0.14: `pr-body` requires an invariant id only for that invariant's test and the modules it imports under its SDD owner. A change elsewhere under the owner, including other files in `tools/gates`, no longer fails for omitting INV-D1, INV-D3 or INV-S1. A diff that edits the covered test without naming the id still fails. The proof is in `tools/gates/knip.test.ts`.
- 2026-12-06 v0.13: Phase 5 root cleanup — Prettier `printWidth` in root `package.json`; `dependency-cruiser`, commitlint and knip configs under `tools/config/`; `gate:lint`, lefthook `commit-msg`, policy commitlint and gate self-tests point at the new paths.
- 2026-12-06 v0.12: Phase 4 deploy — section 6c (Vercel env vars, daily purge cron with `CRON_SECRET`); Turso dev seed script and mock/Turso parity test; Better Auth Drizzle tables in `auth-schema.ts`.
- 2026-12-02 v0.11: `@antithesishq/bombadil` for property-based UI exploration; `scale` token group for the 67% canvas zoom.
- 2026-12-01 v0.10: `markdown-allowlist` permits `src/web/server/adapters/mock/seed/README.md` for the deterministic tracker seed guide.
- 2026-11-30 v0.9: invariant-kind accepts a negative `expectTypeOf` assertion in the owner path as a Type test; `server` Vitest project in `gate:test`; `pnpm db:generate` and `pnpm db:migrate` with drizzle-kit in `tools`; workspace manifests belong to the branch that uses their dependencies, and `owned-paths` lets that branch change `pnpm-lock.yaml` with them; `determinism` exempts the real clock in `src/web/server/clock.ts` from the time rules; a Type test may use `.not.toExtend`. `next.config.ts` sets `agentRules: false`, so `next dev` no longer writes `src/web/AGENTS.md`, which `markdown-allowlist` rejects; `gate:lint` runs `next typegen` before ESLint (`lint:ts`), so the CI lint job resolves `PageProps` without a prior types job.
- 2026-11-30 v0.8: tokens pipeline lists the token groups, `next/font` and the INV-D2 e2e; Code Connect status. Gates (PR #6): knip treats `src/web` `**/*.e2e.ts` files as entry points; Stylelint bans `px`, `rem` and `em` outside the tokens folder, so every length, including `width`, `height`, borders, outlines, the `font` shorthand and `calc()`, is a token.
- 2026-11-30 v0.7: Phase 3 scaffold. Pinned TypeScript 6.0 and ESLint 9 for plugin compatibility; added `@types/*`, `@testing-library/dom` and `@anthropic-ai/sdk` with reasons; commitlint uses a local `body-trailers-only` rule in place of `body-empty`, so only the two attribution trailers may follow the subject; `gate:types` is `next typegen` then `tsc -b src/web tools`; the `axe` self-test scans a fixture page through `tools/gates/axe-cli.ts`, and INV-D3 runs on the root route in `tools/gates/axe.e2e.ts`; `invariants-covered --results` checks that each invariant test ran and passed in the job's report; `ruleset-present` skips `bypass_actors` when the CI token cannot see it, because GitHub hides that field from tokens without admin rights.
- 2026-11-30 v0.6: REZA confirmed: AI review advisory with plain, evidence-only findings; squash merge only; cloud sessions push to the assigned branch name; REZA applies the main ruleset in Phase 3. Phase 2 proposal. Core is a workspace package with an exports map; all timers banned (no motion in v1); motion properties banned in CSS; no-comments for YAML and JSON; ownership read from main; squash merge with PR title gate; pr-body size check; ruleset-present; AI review advisory and mechanical invariant checks required; gate catalogue with self-tests (section 12); Phase 3 build order (section 13); strength column in section 11.
- 2026-11-30 v0.5: Turso (libSQL) replaces PostgreSQL; database section 6b.
- 2026-11-30 v0.4: README in the allowlist; .claude/rules pointer; app-thin allows re-exported route handlers.
- 2026-11-30 v0.3: sign-in limits (section 6a).
- 2026-11-30 v0.2: clarified that user-triggered "Try again" is not an automatic retry.
- 2026-11-30 v0.1: first draft.
