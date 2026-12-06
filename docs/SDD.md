# SDD: KUI Volunteer Tracker

Status: draft v1.3, 2026-12-06. Living document; every change is recorded in the changelog. Companion documents: PRD.md (behavior), TSD.md (tooling and gates), DESIGN.md (visual system).

## 1. Goals that shape the architecture
1. Many agents can work in parallel without touching the same files.
2. The correct pattern is the easiest one. Wrong patterns fail a compiler, linter or test, not a review.
3. Business rules are pure functions that can be checked by property tests (the invariants in section 7).
4. v1 runs on mock data. Real persistence plugs in later without changing features.

## 2. Stack

| Concern | Choice | Reason |
|---|---|---|
| Language | TypeScript, strictest settings | Type errors are the cheapest gate |
| Runtime and package manager | Node.js LTS, pnpm | Lockfile is strict and fast in CI |
| Web framework | Next.js App Router, React | Server Components and Server Actions remove a separate API layer that agents would have to keep in sync |
| Styling | CSS Modules and CSS custom properties generated from Figma tokens | Plain CSS can be gated by Stylelint so that only token values pass |
| Validation | Zod | One schema validates input at every boundary and infers its type |
| Auth | Better Auth (username and password, database sessions) | Avoids hand-written crypto and session code; has a memory adapter for the mock phase |
| Persistence (after mock phase) | Turso (libSQL, SQLite-compatible) with Drizzle | REZA's choice for Vercel; Drizzle's typed schema and migrations make schema drift a compile error. Better Auth uses the same Drizzle connection |
| Charts | Hand-built SVG components in the design system | Two chart types only; a library would bring its own styling outside the tokens |
| Export | CSV written directly; XLSX with exceljs; PDF with @react-pdf/renderer | Three formats requested; each library covers one |
| Tests | Vitest, Testing Library, fast-check, Playwright, axe-core | Unit, property, component, end-to-end, accessibility |
| Hosting | Vercel; GitHub for code and CI | Native Next.js hosting; GitHub Actions and rulesets enforce branching |

Every dependency is listed with its reason in TSD section 3. A new dependency needs a reason added there in the same PR.

## 3. The two main directories

```
src/
  core/   domain and application logic: pure TypeScript
  web/    everything that touches Next.js, React, CSS, the network or storage
```

**Import ban, both directions:**
- `core` imports nothing from `web`, and no framework or I/O package (React, Next.js, node:fs, database drivers, Better Auth). Its only third-party dependency is Zod.
- `web` imports `core` only through each module's public entry, `@kui/core/<module>`. It never reaches into a module's internals.

The ban is enforced four ways (TSD sections 2 and 4): `core` and `web` are separate pnpm workspace packages, so `core` cannot even resolve a package it does not declare; `core`'s `exports` map exposes module entries only; separate TypeScript projects (core has no DOM or Node types); and dependency-cruiser plus ESLint `no-restricted-imports`.

## 4. Directory layout

```
src/
  core/
    shared/          Result type, branded ids, dates (LocalDate, Asia/Jakarta), errors
    people/          users, positions, divisions, archiving
    projects/        project entity, status, goal status
    tasks/           task entity, status machine, backlog reasons, kanban order
    enrollment/      enroll, withdraw, capacity, enrollability
    points/          points editing, review, confirmation, totals, ranks
    analytics/       period maths, KPIs, comparisons, weekly series
    admin/           pure view models for the five admin pages, built from a Snapshot of records and a Clock
    workspace/       open tabs, recently opened
    ports/           repository and service interfaces implemented in web
  web/
    app/             Next.js routes only: thin files that compose features
      (admin)/       admin pages; the route group's layout wraps them in the AppShell, one folder per page
    features/        one folder per user-visible feature (section 5)
    design-system/
      tokens/        generated CSS and TS from design/tokens.json; never edited by hand
      components/    shared components mapped to Figma components
    shell/           App Header, Sidebar, Open Tabs Dock layout
    server/
      adapters/
        mock/        in-memory repositories; deterministic seed in mock/seed/
        turso/       Drizzle repositories on libSQL (after the mock phase)
      auth/          Better Auth wiring
      actions/       adminAction and volunteerAction guards, and the Server Actions for the admin pages
      queries/       one module per admin page: loads a Snapshot through the ports, returns the @kui/core/admin view model
      export/        CSV, XLSX and PDF writers
design/
  tokens.json        snapshot of the Figma variables; the single source of truth for tokens
  baselines/         Figma screenshots used for visual comparison
tools/               custom lint rules, structure checks, token generator
```

## 5. Feature folders

Each feature folder under `src/web/features/` has the same shape:

```
<feature>/
  index.ts           public entry: the only file other code may import
  <Feature>.tsx      top-level view(s)
  actions.ts         Server Actions for this feature (if any)
  queries.ts         server-side reads for this feature
  *.module.css       styles using tokens only
  <feature>.test.tsx component tests
  <feature>.e2e.ts   Playwright tests
```

| Folder | Section | Covers |
|---|---|---|
| `auth` | shared | sign in, sign out, session |
| `open-tabs` | shared | Open Tabs Dock state, open and close tabs |
| `admin-home` | admin | admin homepage panels |
| `projects` | both | project list, stats, search, sort, recently opened (role-specific stats) |
| `task-board` | both | kanban (admin columns; volunteer columns derived from enrollment) |
| `task-list` | admin | General Task, Media and Design, and Administration list tabs with stats; create task dialog |
| `volunteers` | admin | volunteers table, filters, selection, add, edit, archive (single and bulk) |
| `analytics` | admin | admin analytics page |
| `volunteer-home` | volunteer | volunteer homepage panels |
| `project-enrollment` | volunteer | project detail, enroll, confirm, withdraw, goal |
| `my-progress` | volunteer | volunteer analytics page |
| `task-control` | admin | task control panel: status, backlog reason, points, review of enrollments |
| `project-control` | admin | project control panel; create project dialog |
| `report-export` | both | CSV, XLSX and PDF export of Volunteers, Analytics and My Progress |

Rules: a feature never imports another feature. Shared UI goes to `design-system`, shared logic goes to `core`. Routes in `web/app` import features only through `index.ts`.

## 6. Data model

`SignInFailure` is keyed by the typed username, so unknown usernames lock the same way as real ones and the lockout never reveals which accounts exist (INV-S4).

All aggregates (points totals, ranks, progress, on-time rate) are computed from these records and are never stored.

```
User        id, username, name, email, nim?, role(admin|volunteer),
            position(ketua_tim|sekretaris|ketua_hospitality|ketua_media_design|ketua_administration|member|staff),
            division(media_design|administration)  required when role=volunteer, absent for KUI staff admins,
            archivedAt?
Project     id, title, type(camp|event|conference|other), startsOn, endsOn,
            status(planned|in_progress|on_hold|cancelled|finished), heldFrom(planned|in_progress)?  set only while on_hold,
            pointsTarget, cancelledAt?  set only while status=cancelled, createdAt, updatedAt
Task        id, projectId, title, category(general|media_design|administration), dueOn, points, spots,
            status(backlog|preparation|in_progress|finished), backlogReason(none|on_hold|cancelled),
            position, completedOn?, cancelledAt?  set only while backlogReason=cancelled, createdAt, updatedAt
Enrollment  id, taskId, userId, state(enrolled|withdrawn|in_review|confirmed|rejected),
            enrolledAt, withdrawnAt?, reviewedAt?, reviewedBy?, confirmedPoints?
OpenTab     userId, kind(task|project), refId, openedAt, position
RecentView  userId, kind(task|project), refId, viewedAt
SignInFailure  username (normalized string, not a user id), at
Session     managed by Better Auth
```

Dates without a time (`startsOn`, `endsOn`, `dueOn`, `completedOn`) are calendar dates in Asia/Jakarta, stored as ISO `YYYY-MM-DD` text. Instants are stored as ISO 8601 UTC text. Enums are text columns with CHECK constraints, because SQLite has no enum type. Two databases: one for Production, one for Preview and local development.

## 7. Invariants

These are what the verification layer checks. Each one has an id that tests and PRs reference. "Property" means a fast-check property test over generated states; "type" means it cannot compile; "lint" means a lint rule; "e2e" means Playwright.

### Enrollment
- **INV-E1** Active enrollments of a task (state enrolled, in_review or confirmed) never exceed its spots. *Property*
- **INV-E2** A volunteer has at most one non-withdrawn enrollment per task. *Property*
- **INV-E3** Enroll succeeds only for an enrollable task: status backlog with reason none, or preparation; at least one spot; project status planned or in_progress (not on_hold, cancelled or finished). *Property*
- **INV-E6** A volunteer can enroll in a task of category media_design or administration only if their division matches; general tasks are open to every volunteer (PRD requirement, confirmed 2026-11-30). *Property*
- **INV-E4** Withdraw succeeds only while the task is backlog or preparation. *Property*
- **INV-E5** Only users with role volunteer can enroll, and only for themselves. *Property and e2e*

### Tasks and projects
- **INV-T1** Task status moves only forward: backlog → preparation → in_progress → finished. *Property; the status type exposes only legal transition functions*
- **INV-T1a** A task advances one status at a time; a backlog task advances only when its reason is none; on_hold can return to none, and a cancelled task never advances until it is reactivated. *Property*
- **INV-T7** Reactivating a cancelled task sets backlogReason to none and clears cancelledAt, keeps its enrollments, and is allowed only while the task is within its 30 days. Cancelling sets cancelledAt to today. *Property*
- **INV-T8** A task is purgeable if and only if backlogReason is cancelled and 30 or more calendar days have passed since cancelledAt. Purging deletes the task and all its enrollments, and never touches a task that is not purgeable. *Property*
- **INV-T6** Project status moves planned → in_progress → finished. on_hold is reachable from planned or in_progress and returns to the status it left; cancelled is reachable from any non-finished status; it leaves only through reactivateProject, within 30 days. *Property*
- **INV-T9** Reactivating a cancelled project sets status to planned and clears cancelledAt, keeps its tasks and enrollments, and is allowed only while the project is within its 30 days. Cancelling sets cancelledAt to today. *Property*
- **INV-T10** A project is purgeable if and only if status is cancelled and 30 or more calendar days have passed since cancelledAt. Purging deletes the project, all its tasks, their enrollments and the recent views of the project, and never touches a project that is not purgeable. *Property*
- **INV-T2** backlogReason is none unless status is backlog. *Type (discriminated union) and property*
- **INV-T3** completedOn is set if and only if status is finished. *Type and property*
- **INV-T4** Points are a non-negative integer and can change only while status is not finished. *Property*
- **INV-T5** In the volunteer kanban, a task the volunteer is enrolled in shows under Enrolled when its status is backlog, otherwise under its status. *Property*

### Points and ranks
- **INV-P1** Enrollments enter in_review only when their task becomes finished. *Property*
- **INV-P2** Only an admin can confirm or reject. confirmedPoints is set once, equals the task's points at that moment, and never changes. *Property*
- **INV-P3** Performance points = sum of confirmedPoints of confirmed enrollments in the period. in_review and enrolled points are never included. *Property*
- **INV-P4** Ranks use competition ranking (1, 2, 2, 4) over non-archived volunteers. Division rank uses the same rule within one division. Rank 1 exists whenever there is at least one volunteer. *Property*
- **INV-P5** The sum of per-division points equals total points for the same period. *Property*

### Goals and analytics
- **INV-G1** For a project that is not cancelled, goal status is exactly one of Achieved, On track, Enroll in more, Not achieved, decided by the rule in PRD section 6. A cancelled project has no goal status and is excluded from goal counts. *Property (total and exclusive)*
- **INV-G2** Enrollments on a cancelled task (backlog reason cancelled) never count toward enrolled or in-review points. *Property*
- **INV-A1** Completed-on-time is between 0 and 1, and undefined when there are no finished tasks. *Property*
- **INV-A2** Period comparisons use the previous period of the same length. *Property*
- **INV-A3** Exports in CSV, XLSX and PDF contain the same rows and values as the screen for the same filters and period. *Integration test that renders all three and compares*

### Access and data
- **INV-S1** Every Server Action checks the session and role before reading input. *Lint rule: actions must be created through `adminAction` or `volunteerAction` helpers*
- **INV-S2** A volunteer can read only their own enrollments, progress and goals. *e2e*
- **INV-S4** Sign-in failure messages are identical for an unknown username, a wrong password and an archived account. *e2e*
- **INV-S5** A username with 5 failed sign-ins in the last 15 minutes cannot sign in until 15 minutes after the fifth failure, even with the right password; a success resets the count. *Property (pure lockout function with an injected clock) and e2e*
- **INV-U1** Every panel renders exactly one of: content, empty, no results, loading, error. An error in one panel never removes another panel's content. *Component tests*
- **INV-S3** Archived users cannot sign in, are excluded from rankings and lists, and keep their confirmed history. *Property and e2e*

### Structure and design
- **INV-D1** No color, font, size, spacing, radius or shadow literal appears outside `design-system/tokens`. *Lint (Stylelint and ESLint)*
- **INV-D2** Every screen in the design renders in Dark and Light with no token missing in either mode. *Token generator check and e2e screenshots in both modes*
- **INV-D3** No serious or critical axe violations on any route. *e2e*

### 7a. Invariant owners and kinds

The mechanical verification checks (TSD section 9) read this table. An invariant is checked once its owner path exists. Kinds: Property (fast-check), Type (a gate self-test that expects the compile to fail, or a negative `expectTypeOf` assertion in the owner path that `gate:types` compiles), Lint (a gate self-test), Component (`*.test.tsx`), Integration (`*.test.ts` in the owner), e2e (`*.e2e.ts`). Invariants marked with an assumption rest on PRD assumptions that REZA has not yet confirmed; their tests change if the assumption does.

| Id | Kind | Owner |
|---|---|---|
| INV-E1, INV-E2, INV-E4, INV-E6 | Property | `src/core/enrollment` |
| INV-E3 (A7) | Property | `src/core/enrollment` |
| INV-E5 | Property | `src/core/enrollment` |
| INV-E5 | e2e | `src/web/features/project-enrollment` |
| INV-T1, INV-T4, INV-T5 | Property | `src/core/tasks` |
| INV-T1a (A8) | Property | `src/core/tasks` |
| INV-T2, INV-T3 | Type, Property | `src/core/tasks` |
| INV-T6, INV-T9, INV-T10 | Property | `src/core/projects` |
| INV-P1, INV-P2, INV-P3, INV-P4, INV-P5 | Property | `src/core/points` |
| INV-G1, INV-G2 (A9) | Property | `src/core/projects` |
| INV-A1, INV-A2 | Property | `src/core/analytics` |
| INV-P4, INV-P5, INV-A1, INV-A2 (admin views) | Property | `src/core/admin` |
| INV-A3 | Integration | `src/web/features/report-export` |
| INV-S1 | Lint | `tools/gates` |
| INV-S2 | e2e | `src/web/features/my-progress` |
| INV-S3, INV-S5 | Property | `src/core/people` |
| INV-S3, INV-S4, INV-S5 | e2e | `src/web/features/auth` |
| INV-U1 | Component | `src/web/design-system/components` |
| INV-D1 | Lint | `tools/gates` |
| INV-D2 | Lint | `tools/tokens` |
| INV-D2 | e2e | `src/web/design-system/components` |
| INV-D3 | e2e | `tools/gates` |

## 8. Key interfaces

```ts
type Result<T, E> = { ok: true; value: T } | { ok: false; error: E }

interface Clock { today(): LocalDate; now(): Instant }

interface TaskRepository {
  byId(id: TaskId): Promise<Task | null>
  byProject(id: ProjectId): Promise<Task[]>
  save(task: Task): Promise<void>
}
interface EnrollmentRepository {
  byTask(id: TaskId): Promise<Enrollment[]>
  byUser(id: UserId): Promise<Enrollment[]>
  save(e: Enrollment): Promise<void>
}

enroll(input: { task: Task; project: Project; existing: Enrollment[]; actor: User; now: Instant })
  : Result<Enrollment, 'not_volunteer' | 'wrong_division' | 'not_enrollable' | 'full' | 'already_enrolled'>
withdraw(input: { enrollment: Enrollment; task: Task; actor: User; now: Instant })
  : Result<Enrollment, 'not_owner' | 'too_late'>
advanceTask(task: Task, today: LocalDate): Result<Task, 'on_hold' | 'cancelled' | 'already_finished'>
reactivateTask(task: Task, today: LocalDate): Result<Task, 'not_cancelled' | 'expired'>
isPurgeable(task: Task, today: LocalDate): boolean
reactivateProject(project: Project, today: LocalDate): Result<Project, 'not_cancelled' | 'expired'>
isProjectPurgeable(project: Project, today: LocalDate): boolean
setProjectStatus(project: Project, to: ProjectStatus): Result<Project, 'illegal_transition'>
lockout(failures: SignInFailure[], now: Instant): { locked: false } | { locked: true; until: Instant }
setPoints(task: Task, points: number): Result<Task, 'finished' | 'invalid_points'>
review(e: Enrollment, task: Task, actor: User, decision: 'confirm' | 'reject', now: Instant)
  : Result<Enrollment, 'not_admin' | 'not_in_review'>
performancePoints(enrollments: Enrollment[], period: Period): number
ranks(volunteers: User[], points: Map<UserId, number>): Map<UserId, number>
goalStatus(input: { project: Project; confirmed: number; inReview: number; enrolled: number }): GoalStatus

interface SnapshotSource { load(): Promise<Snapshot> }
```

Snapshot holds users, projects, tasks and enrollments.

The use cases in `core` are pure. A Server Action loads the records through the repositories, calls the use case, and saves the result. Domain errors are values, never exceptions.

## 9. Request flow
- **Reads**: a route renders a feature's Server Component, which calls its `queries.ts`; `queries.ts` calls `src/web/server/queries/<page>`, which loads records through the repositories in `web/server/adapters` and builds the view model with `@kui/core/admin`.
- **Writes**: a `<form>` posts to a Server Action. The action goes through `adminAction` or `volunteerAction` (session, role, Zod), then the core use case, then the repository save, then `revalidatePath`.
- **Export**: a Route Handler builds the same view model as the screen, then hands it to the CSV, XLSX or PDF writer. The handler is exported from the `report-export` entry; the file in `web/app` only re-exports it. The Better Auth handler is exported from the `auth` entry the same way.
- **Composition across features**: features never import each other. The Open Tabs Dock renders links to URLs (`/tasks/[id]/control`, `/projects/[id]/control`). The route files in `web/app` decide which feature renders at each URL, so `web/app` is the only place where features meet.

## 10. Multi-agent model
- The orchestrator assigns a feature folder or core module and a branch `<agent>/<folder>` before work starts. The assignment is recorded in `ownership.json`.
- CI rejects any PR whose changed files fall outside the paths its branch owns (TSD section 6).
- Work on a shared area (`core/*`, `design-system`, `shell`, `tools`, configuration) is its own assignment, serialized.

## Changelog
- 2026-12-06 v1.3: production Turso path wires Better Auth through the Drizzle adapter on the same libSQL connection as domain data; scheduled purge complements purge-on-write via `/api/cron/purge`.
- 2026-12-02 v1.2: cancelled projects can be reactivated to planned within 30 days and are then purged with their tasks, enrollments and recent views (INV-T6 reworded, INV-T9, INV-T10, Project.cancelledAt, reactivateProject, isProjectPurgeable). Section 7a owns INV-T9 and INV-T10 in `src/core/projects`.
- 2026-12-01 v1.1: mock adapter seed lives in `src/web/server/adapters/mock/seed/` as the shared MemorySeed graph for mock mode and Turso adapter tests.
- 2026-12-01 v1.0: cancelled tasks can be reactivated within 30 days and are then purged (INV-T7, INV-T8, cancelledAt, reactivateTask, isPurgeable).
- 2026-11-30 v0.9: `src/core/admin` view models and `src/web/server/queries` per admin page; SnapshotSource port; `Project.heldFrom` so an on_hold project returns to the status it left (INV-T6); admin pages in the `(admin)` route group; Type invariants may use a negative `expectTypeOf` assertion.
- 2026-11-30 v0.8: core and web are workspace packages, imports use `@kui/core/<module>`; section 7a gives each invariant an owner path and a kind for the mechanical checks.
- 2026-11-30 v0.7: persistence is Turso (libSQL) with Drizzle, per REZA; SQLite storage conventions; cancelled tasks are permanent.
- 2026-11-30 v0.6: SignInFailure record; nullable division for staff admins; project transitions (INV-T6); task advance rules (INV-T1a); cancelled projects and tasks in goals (INV-G1, INV-G2); wrong_division error; route handler and dock composition rules.
- 2026-11-30 v0.5: INV-S5 sign-in lockout.
- 2026-11-30 v0.4: task-control and project-control features; INV-S4 and INV-U1 from the approved states.
- 2026-11-30 v0.3: INV-E6 is a confirmed requirement.
- 2026-11-30 v0.2: task category adds administration; INV-E6 added for division-restricted categories.
- 2026-11-30 v0.1: first draft.
