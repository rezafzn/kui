# KUI Tracker deterministic seed

Agent-facing guide for the dummy database used by mock mode and Turso adapter tests.

## What this is

TypeScript domain records that form a `MemorySeed`:

- `users`, `projects`, `tasks`, `enrollments` (admin `Snapshot`)
- `recentViews` (Recently Opened panels)

Clock is fixed at `2027-12-08T02:00:00.000Z` (Jakarta day `2027-12-08`). No `Date.now` / `Math.random`.

## Plug-in points

| Consumer | Path | How it loads |
|---|---|---|
| Mock backend | `src/web/server/data/select.ts` | `memoryBackend(fixtureSeed, fixedClock(fixtureNow))` when `KUI_DATA` is not `turso` |
| Re-export | `src/web/server/adapters/mock/fixtures.ts` | `export *` from this folder |
| Turso integration | `src/web/server/adapters/turso/backend.test.ts` | Saves each seed row through repository `save` after migrate |
| Schema contract | `src/web/server/adapters/turso/schema.ts`, `drizzle/0000_*.sql` | Seed must satisfy CHECK constraints and FKs |

Do not invent SQL-only shapes. Keep branded ids and core types so mock and Turso share one graph.

## How to regenerate / extend

1. Edit the modules in this folder (`users.ts`, `projects.ts`, `tasks.ts`, `enrollments.ts`, `views.ts`).
2. Update `totals.ts` to match the new counts and documented top performers.
3. Run `pnpm exec vitest run --project server src/web/server/adapters/mock/seed/seed.test.ts`.
4. Run `pnpm exec vitest run --project server src/web/server/queries/queries.test.ts` and adjust expectations if panel anchors change.
5. Run `pnpm gate:fast` before opening a PR.
6. Never change `@kui/core` enroll / advance / goal / points rules to make invalid stories pass. If a scenario cannot be legal under current rules, drop it or document the blocker.

## Invariants and scenarios covered

- Both divisions (`media_design`, `administration`) and both permission roles (`admin`, `volunteer`).
- Positions across BPH labels plus `member` / `staff`.
- Project statuses: planned, in_progress, on_hold (from planned and from in_progress), cancelled, finished.
- Task statuses: backlog / preparation / in_progress / finished; backlog reasons none, on_hold, cancelled.
- Enrollment states: enrolled, withdrawn, in_review, confirmed, rejected.
- Archived volunteers keep confirmed history (INV-S3).
- **A7:** on-hold projects (`p-exchange`, `p-booth`) have open-looking tasks but **zero** active enrollments.
- **A8:** cancelled tasks stay `backlog` + `cancelled` (e.g. `t-retreat-rundown`); on-hold backlog `t-summit-branding` does not advance.
- **A9:** cancelled projects/tasks exist; cancelled-task enrollments do not count toward goal on-track in core.
- Division-restricted tasks only enroll matching volunteers; general tasks enroll both divisions.
- Active enrollments never exceed `spots`.
- Confirmed rows always set `confirmedPoints`; other states leave it null.

## Expected totals (`seedTotals`)

| Metric | Value |
|---|---|
| Admins | 4 |
| Volunteers (incl. archived) | 24 |
| Active volunteers | 22 |
| Archived volunteers | 2 |
| Projects | 12 (planned 2, in_progress 3, on_hold 2, cancelled 2, finished 3) |
| Tasks | 37 (cancelled backlog 3, on-hold backlog 1) |
| Enrollments | 64 |
| Recent views | 6 |
| Top overall / media | Ayu Lestari, 46 pts (membership year 2027) |
| Top administration | Bima Saputra, 23 pts |
| Analytics 4w tasks completed | 2 (`completedOn` in 2027-11-11…2027-12-08) |

E2E anchors preserved: `Ayu Lestari`, `Bima Saputra`, clock date Wednesday 8 December 2027.

## Sign-in and dev passwords (mock mode)

When `KUI_DATA` is not `turso` (the default local mode), sign in with each seed user's **username** (not the internal id) and the shared dev password.

| Setting | Purpose |
|---|---|
| `KUI_DEV_SEED_PASSWORD` | Optional override for the mock-only seed password. Never set in production. |
| Default password | `kui-dev-seed` when the env var is unset (development and e2e only). |

Examples:

| User | Username | Role |
|---|---|---|
| Reza Pratama | `reza` | admin |
| Sari Wulandari | `sari` | admin |
| Ayu Lestari | `ayu.lestari` | volunteer |
| Archived volunteer (INV-S3) | `joko.santoso` | volunteer |

After sign-in, `reza` lands on `/` as admin and `ayu.lestari` lands on `/` as volunteer. The mock dev bar (development only) offers **Reset seed** to reload `fixtureSeed`, clear in-memory edits, and reset Better Auth's memory adapter. Use **Sign out** and sign in again to switch users.

`KUI_MOCK_VIEWER` remains available only under Vitest for unit tests.

## Related analysis

Project store analysis (rules, schema, admin panels, A7–A9): see the coordinator Project doc `docs/seed-analysis.md` for this seed task.
