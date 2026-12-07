# KUI Volunteer Tracker

A dashboard for the International Office (KUI) volunteer team at Universitas Negeri Jakarta. Admins plan projects and tasks, set points and track performance. Volunteers find tasks to join, follow their own tasks, and see their points, rank and project goals.

## Status

Phases 1–4 are complete. The admin and volunteer apps run on deterministic mock data locally; production deploy on Vercel uses Turso, Better Auth, and a daily purge cron (see Getting started).

| Phase | Scope | State |
|---|---|---|
| 1 | PRD, structured Figma file and DESIGN.md, SDD and TSD | done |
| 2 | Verification layer and foundation | done |
| 3 | Repository scaffold with every gate proven by a failing and a passing run | done |
| 4 | Design system, Turso persistence, Better Auth, deploy and purge cron | done |
| 5 | Cleanup / docs / deploy / admin go-live | planned |
| 6 | Volunteer foundation + volunteer-home | planned |
| 7 | project-enrollment | planned |
| 8 | my-progress + report-export + v1 close | planned |

## Documents

| Document | What it answers |
|---|---|
| [docs/PRD.md](docs/PRD.md) | What the product does, for whom, and what is out of scope |
| [docs/DESIGN.md](docs/DESIGN.md) | Screens, tokens, typography, components and the approved states |
| [docs/SDD.md](docs/SDD.md) | Stack, the two main directories, feature folders, data model, interfaces, invariants |
| [docs/TSD.md](docs/TSD.md) | TypeScript, lint, tests, CI, branching, and how each rule is enforced |
| [AGENTS.md](AGENTS.md) | How AI agents work in this repository |

The documents are living. Every change is recorded in the changelog at the end of each one.

Design source: [Figma, Dashboard IO](https://www.figma.com/design/WqwbailLITfP3B4TbWuvXe/Dashboard-IO-UNJ).

## Planned stack

TypeScript, Next.js (App Router) and React, CSS Modules with tokens generated from Figma, Zod, Better Auth, Turso (libSQL) with Drizzle after a mock-data phase, Vitest, fast-check and Playwright, deployed on Vercel. SDD section 2 gives the reason for each choice.

## Getting started

Node.js 22 and pnpm 10. `pnpm install` also installs the git hooks. `pnpm gate` runs every required check.

Local mock mode (default) uses deterministic seed data. Sign in at `/sign-in` with a seed username and the dev password documented in `src/web/server/adapters/mock/seed/README.md` (`kui-dev-seed` by default).

### Run locally for debugging

Mock mode needs no database or Turso credentials. From the repository root:

```bash
pnpm install
pnpm --filter @kui/web exec next dev --port 3000
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Better Auth defaults to that origin in development; if you pick another port, set `BETTER_AUTH_URL` to the same origin with no trailing slash (for example `BETTER_AUTH_URL=http://127.0.0.1:3000`).

Sign in with a seed **username** (for example `reza` or `ayu.lestari`) and the dev password above. In development, the mock dev bar can reset in-memory seed data after you try server actions or edits.

For a production build closer to CI and Playwright (port 3100):

```bash
pnpm --filter @kui/web build
BETTER_AUTH_URL=http://127.0.0.1:3100 KUI_DEV_SEED_PASSWORD=kui-dev-seed pnpm --filter @kui/web start --port 3100
```

**Turso / Vercel (admin deploy):** set `KUI_DATA=turso`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, and `CRON_SECRET` per `docs/TSD.md` sections 6b–6c. Run `pnpm db:migrate` before promoting; for `kui-dev` only, `KUI_ALLOW_TURSO_SEED=1 pnpm db:seed-dev` loads the fixture after migrate.

## How work happens

- `main` is protected by a ruleset once Phase 3 applies it. Every change goes through a pull request from a branch named `<agent>/<folder>`.
- One branch has one owner and covers one feature folder or one shared area.
- A pull request opens only when every gate passes. Review is by gates passed and invariants verified, never by size.
