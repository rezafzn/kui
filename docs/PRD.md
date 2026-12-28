# PRD: KUI Volunteer Tracker (Dashboard IO)

Status: draft v1.3, 2026-12-28. A living document; every change is recorded in the changelog at the end.
Sources: Figma "Dashboard-IO-UNJ" (Admin and Volunteer sections), the AD/ART draft of 27 Nov 2026, REZA's answers of 30 Nov 2026.

## 1. Who it is for

| User | Who they are | What they need |
|---|---|---|
| Admin | BPH (Ketua Tim, Sekretaris, Ketua Bagian Hospitality, Ketua Divisi Media & Design, Ketua Divisi Administration) and KUI staff | Plan projects and tasks, set points, see who does what, measure performance, export reports |
| Volunteer | Active UNJ students selected into the team (identified by NIM) | Find tasks to join, track their own tasks, points, rank and project goals |

There are two sections in v1: Admin and Volunteer. Finer roles (team lead, division head) are data labels on a person, not separate permission sets.

## 2. Problem

The KUI volunteer team runs camps, events and conferences with tasks spread across two divisions plus a Hospitality duty that every volunteer must do. Today the team cannot see in one place who is enrolled in what, how points add up, or whether each project's goals are on track. Performance evaluation (mid-term at month 6, end of the one-year period) needs that record.

## 3. Organization model (from the AD/ART)

- Divisions: **Media & Design** and **Administration**. Every volunteer belongs to exactly one.
- **Hospitality** is not a division. It is a mandatory duty for every volunteer (the buddy role), coordinated by the Ketua Bagian Hospitality.
- Positions: Ketua Tim, Sekretaris, Ketua Bagian Hospitality, Ketua Divisi Media & Design, Ketua Divisi Administration, Anggota (member).
- A membership period is one calendar year (two semesters).

## 4. Core concepts

- **Project**: a camp, event or conference with dates, a type, contributors, and a points target per volunteer set by the admin.
- **Task**: work inside a project. It has a category, a due date, a points value, and a number of spots.
  - Categories: **General** (anyone can take it, including Hospitality duty), **Media & Design** and **Administration**. The two division categories are specialized tasks for that division.
- **Task status** (admin view): Backlog, Preparation, In Progress, Finished.
  - Backlog means the task is being prepared. A Backlog task may be marked **On hold** or **Cancelled** as a sub-category. A cancelled task can be reactivated for 30 days, then it is deleted.
- **Enrollment**: a volunteer joining a task. An enrolled volunteer can withdraw.
  - In the volunteer view, a task the volunteer joined that has not started appears under **Enrolled**. After that it follows the task's status: Preparation, In Progress, Finished.
- **Open for enrollment**: the tasks, and the projects containing them, that a volunteer can still join.
- **Points**: the admin sets a task's points when creating it and can change them while the task is still active. Points count toward a volunteer's performance only after an admin confirms them. Points in review are not counted.
- **Project goal** (per volunteer, per project): Achieved, On track, Enroll in more, or Not achieved.
- **Open Tabs Dock**: the tasks and projects the user currently has open. X closes a tab. Opening a tab is where the admin will control a task or project (designed later).

## 5. User flows

### Shared
1. **Sign in** with username and password, with an optional "Keep me signed in".
   - One generic error covers a wrong username, a wrong password and an archived account.
   - After 5 failed attempts for the same username within 15 minutes, sign-in for that username is locked for 15 minutes. The message shows the clock time it unlocks (for example "Try again after 18:25"), not a live countdown. A successful sign-in resets the count. Separately, each IP address is limited to 20 sign-in requests per minute.
   - An expired session keeps the username and asks for the password again.
   - After a successful sign-in, an admin lands on the admin Homepage and a volunteer lands on the volunteer Homepage. A `next` path is kept only when it is a same-origin route that role may open. *(Assumption A13)*
   - "Forgot password" is hidden in v1.
2a. **Account menu** has Sign out only. The theme follows the system.
2. **Navigate** with the sidebar. The current page is highlighted. The header shows the date and the account icon.
3. **Open Tabs Dock**: opening a task or project adds a tab. X closes it.

### Admin
4. **Homepage**: shows the top performing volunteer overall and per division, ongoing projects with progress, the latest projects, and upcoming tasks in three panels: General, Media & Design, and Administration.
5. **Projects**: stats (Projects, Finished, In Progress, On Hold, Cancelled), Recently Opened, and the project list. Search, Sort, View and Create.
6. **Tasks**: tabs for the Kanban Board, General Task, Media and Design, and Administration. The Administration tab is not drawn yet; it mirrors the Media and Design tab.
   - The kanban has Backlog, Preparation, In Progress and Finished columns.
   - The General Task tab shows stats, recently opened tasks, and the task list.
7. **Volunteers**: a table of volunteers (name, email, division, role, points against the top scorer, active tasks, last active).
   - Search by name or email. Filter by division (segmented) and by role.
   - Select rows to bulk delete. Each row has edit and delete. Export and Add volunteer.
8. **Analytics**:
   - Four KPIs (active volunteers, tasks completed, average points per volunteer per week, completed on time), each compared with the previous period.
   - Average points per week, this period against the previous one.
   - Top volunteers, volunteers by division, tasks by status, active projects, and the top performer of each division.
   - Period: 4 weeks, Quarter or Year. Export.

### Volunteer
9. **Homepage**:
   - Profile card, Performance Points (confirmed only), Overall Rank and Division Rank.
   - Next Tasks: enrolled tasks, soonest due first, with days left and status. "View all tasks" opens the Task page.
   - My Projects: progress toward the target, with an On track or Enroll in more chip.
   - Open for Enrollment: Enroll opens the project page.
   - Project Goals: counts of Achieved, In progress and Not achieved.
10. **Projects**:
    - Stats: Open for Enrollment, Enrolled, In Progress, Finished, Goals Achieved. Clicking a stat filters the list.
    - Recently Opened, and all projects (newest first). "View tasks" opens Project Detail.
11. **Project Detail and enrollment**:
    - Tasks You Can Take shows division, due date, points and spots left. Enroll marks a task Selected, then the volunteer confirms. Full tasks are disabled. A volunteer can withdraw.
    - Your Goal Here shows the target, with a bar split into earned and enrolled points and how many more points are needed.
    - Your Tasks in This Project.
12. **Task**: a kanban with Enrolled, Preparation, In Progress and Finished columns. Each card shows the title, project, due date, division and points.
13. **My Progress**:
    - Four KPIs (total points, leaderboard rank, tasks completed, completed on time) against the last period.
    - Points per week against the division average over the last 12 weeks.
    - Top volunteers, with the volunteer highlighted and the gap to first and third place.
    - Project goals table: confirmed and pending points against the target, tasks done and open, and status.
    - Period switch and export.

### Admin dialogs (DESIGN.md §10.5)
15. **Create project** and **Create task**. A task has a category (General, Media & Design or Administration), a due date, points and spots.
16. **Task control panel**, opened from the task's tab in the Open Tabs Dock.
    - While the task is active: move its status forward, set a backlog reason, and change its points.
    - Once the task is finished: confirm or reject each enrollment in review.
17. **Project control panel**, opened from the project's tab.
18. **Add volunteer** and **Edit volunteer**. **Remove volunteer** (single or bulk) archives them.

### States (DESIGN.md §10.1)
19. Every panel has its own empty, no-results, loading and error state. "Try again" reloads only that panel, and one failing panel never blanks the page. The empty-state action shows only when the viewer can fix it.

### Exports
14. Volunteers, Analytics and My Progress export to **CSV, XLSX and PDF**. An export carries the same rows and values the screen shows for the same filters and period.

## 6. Feature behavior rules
- **Enrollable task**: status Backlog (not on hold, not cancelled) or Preparation, at least one spot left, project not finished or cancelled. Preparation tasks still take enrollments (confirmed by REZA, Q3).
- **Division tasks**: Media & Design and Administration tasks can be taken only by volunteers of that division. General tasks are open to everyone. (confirmed by REZA, 2026-11-30)
- **Project status**: Planned, In Progress, Finished, plus On Hold (returns to where it was) and Cancelled. A cancelled project can be reactivated for 30 days, which returns it to Planned, then it is deleted together with its tasks, their enrollments and recent views. Tasks of an on-hold project cannot take new enrollments. *(Assumptions A7 and A12)*
- **Task advance**: one step at a time. An on-hold Backlog task must be taken off hold before it advances. A cancelled task never advances; it must be reactivated first, which returns it to Backlog as active. A task cancelled for 30 days is deleted together with its enrollments. *(Assumption A8, revised by REZA 2026-12-01)*
- **Cancelled work and goals**: a cancelled project has no goal status and is left out of goal counts. Points enrolled on a cancelled task do not count toward On track. *(Assumption A9)*
- **Withdraw**: allowed until the task enters In Progress, after a confirm dialog. A volunteer who withdrew can enroll again while spots remain. *(Assumption A2)*
- **Enroll**: the volunteer selects one or more tasks, then confirms them together in a confirm bar.
- **Points editing**: allowed until the task is Finished. Confirmed points keep the value they had when confirmed.
- **Point confirmation**: when a task is Finished, each of its enrollments goes into review. An admin confirms or rejects each one. The control for this lives in the task control panel opened from the dock (next design objective).
- **Performance points**: the sum of confirmed points in the current membership period. *(Assumption A3)*
- **Ranks**: Overall Rank compares a volunteer with all active volunteers. Division Rank compares them only within their own division. Ties share a rank (1, 2, 2, 4). *(Assumption A4)*
- **Project goal status** for a volunteer on a project:
  - Achieved: confirmed points are at or above the target.
  - Not achieved: the project is finished and confirmed points are below the target.
  - On track: confirmed, in-review and enrolled points together reach the target.
  - Enroll in more: everything else.
- **Completed on time**: Finished tasks whose completion date is on or before their due date, divided by all Finished tasks. Shown as "—" when there are none.
- **Theme**: Dark and Light, following the system setting. The manual switch is undesigned.
- **Volunteer delete**: archives the volunteer. Their history stays in the analytics. *(Assumption A5)*
- **Data**: v1 runs on seeded mock data. Mock data stands in for real data until the Turso persistence adapter lands. The app is deployed on Vercel.
- **Canvas scale**: the UI renders at 67% of the 1920 Figma canvas sizes while filling the viewport. *(Assumption A10)*
- **Project reactivation**: reactivating a cancelled project returns it to Planned, whatever status it had before it was cancelled. A project cancelled for 30 days is deleted with its tasks, their enrollments and recent views. *(Assumption A12, awaiting REZA's confirmation)*
- **Component kit**: page consistency uses the Figma-backed design system in `src/web/design-system` and `src/web/shell`. shadcn/ui is not adopted because its Tailwind utilities conflict with INV-D1. *(Assumption A11)*
- **Role homepages**: Admin Homepage stays at `/`. Volunteer pages use the `/volunteer` prefix: `/volunteer`, `/volunteer/projects`, `/volunteer/tasks`, and `/volunteer/my-progress`. After sign-in, `/volunteers` and `/analytics` stay admin-only. A signed-in volunteer who opens an admin route is sent to `/volunteer`. A signed-in admin who opens a volunteer route is sent to `/`. *(Assumption A13)*

## 7. Out of scope for v1
- Password reset and self sign-up
- Notifications
- Layouts narrower than 1920 px
- Adopting the Tailwind-based shadcn/ui package
- Hospitality duty rostering and confirmation (ART Pasal 9)
- Facility and room logging (ART Pasal 11–12)
- Certificates, letters and attendance (Sekretaris and Administration duties)
- A separate permission set for team leads or division heads
- Still undesigned, so not built: Sort and View options, panel "…" menus, sidebar global search results, the Reports page, Edit Profile

## 8. Open questions
- **Q4.** Do performance points and ranks reset each membership period, or count from the start of membership (A3)?
- **Q5.** Should a rejected point confirmation be possible, and does the volunteer see why?
- **Q6.** Is the points target one number for all volunteers in a project, or set per volunteer?
- **Q7.** What do the "vs last quarter" comparisons use when the period is 4 weeks or Year: the previous period of the same length?

## Resolved questions
- Q2 (2026-12-03): admins are all BPH members and KUI staff; `role=admin` on the user record is the permission flag (D5).
- Q1 (2026-11-30): Administration is its own task category, like Media & Design.
- Q3 (2026-11-30): Preparation tasks are still open for enrollment.
- Q8 (2026-11-30): 5 failed attempts per username in 15 minutes lock that username for 15 minutes, showing the unlock time; 20 requests per minute per IP.
- Q9 (2026-11-30): the admin homepage gets an Upcoming Administration tasks panel.
- A7 and A9 (2026-12-01): approved by REZA.
- A8 (2026-12-01): approved with a change. A cancelled task can be reactivated, and is deleted after 30 days.
- Q10 (2026-12-02): yes. A cancelled project is reactivatable and deleted after 30 days, like a task (A12).
- A6 (2026-11-30): division tasks are restricted to that division's volunteers; promoted from assumption to requirement.

## Changelog
- 2026-12-28 v1.3: assumption A13 revised: volunteer pages use the `/volunteer` prefix so they no longer collide with admin `/`, `/projects`, and `/tasks`.
- 2026-12-28 v1.2: assumption A13: admin and volunteer Homepages share `/`; post-login redirect follows role and keeps a safe `next` only when that role may open it.
- 2026-12-03 v1.1: Q2 resolved (D5): every BPH position and KUI staff user is an admin via the `admin` role.
- 2026-12-02 v1.0: Q10 resolved; a cancelled project can be reactivated within 30 days and is then deleted with its tasks; assumption A12 (reactivation returns the project to Planned) awaits REZA's confirmation.
- 2026-12-02 v0.9: assumptions A10 (67% canvas scale) and A11 (design system instead of shadcn/ui).
- 2026-12-01 v0.8: A7 and A9 approved; A8 changed so a cancelled task can be reactivated and is deleted after 30 days; Q10 opened.
- 2026-11-30 v0.7: deployment on Vercel with Turso; cancelled tasks are permanent (A8).
- 2026-11-30 v0.6: assumptions A7 to A9 on project status, task advance and cancelled work.
- 2026-11-30 v0.5: Q8 and Q9 resolved.
- 2026-11-30 v0.4: approved missing states and dialogs added (DESIGN.md §10); Q8 and Q9 opened.
- 2026-11-30 v0.3: division-restricted tasks confirmed as a requirement.
- 2026-11-30 v0.2: Administration task category added; Preparation stays enrollable; Q1 and Q3 resolved.
- 2026-11-30 v0.1: first draft from the Phase 1 audit, the AD/ART and REZA's answers.
