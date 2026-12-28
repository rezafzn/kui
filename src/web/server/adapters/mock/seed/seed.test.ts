import { isActiveEnrollment } from "@kui/core/enrollment";
import { activeVolunteers } from "@kui/core/people";
import { performancePoints } from "@kui/core/points";
import { takesEnrollments } from "@kui/core/projects";
import { membershipYear } from "@kui/core/shared";
import { acceptsEnrollment, isCancelled } from "@kui/core/tasks";
import { describe, expect, test } from "vitest";
import { fixtureSeed, fixtureToday, seedTotals } from "./index";

describe("deterministic tracker seed", () => {
  test("counts match the documented totals", () => {
    const { users, projects, tasks, enrollments, recentViews } = fixtureSeed;
    expect(users.filter((u) => u.role === "admin")).toHaveLength(seedTotals.admins);
    expect(users.filter((u) => u.role === "volunteer")).toHaveLength(seedTotals.volunteers);
    expect(activeVolunteers(users)).toHaveLength(seedTotals.activeVolunteers);
    expect(users.filter((u) => u.archivedAt !== null)).toHaveLength(seedTotals.archivedVolunteers);
    expect(projects).toHaveLength(seedTotals.projects);
    expect(tasks).toHaveLength(seedTotals.tasks);
    expect(enrollments).toHaveLength(seedTotals.enrollments);
    expect(recentViews).toHaveLength(seedTotals.recentViews);
    expect(tasks.filter((t) => t.status === "backlog" && t.backlogReason === "cancelled")).toHaveLength(
      seedTotals.tasksCancelled,
    );
    expect(tasks.filter((t) => t.status === "backlog" && t.backlogReason === "on_hold")).toHaveLength(
      seedTotals.tasksOnHold,
    );
    for (const [status, count] of Object.entries(seedTotals.projectsByStatus)) {
      expect(projects.filter((p) => p.status === status)).toHaveLength(count);
    }
  });

  test("top performers match documented standings for the membership year", () => {
    const period = membershipYear(fixtureToday);
    const scored = activeVolunteers(fixtureSeed.users).map((volunteer) => ({
      volunteer,
      points: performancePoints(
        fixtureSeed.enrollments.filter((e) => e.userId === volunteer.id),
        period,
      ),
    }));
    scored.sort((a, b) => b.points - a.points || a.volunteer.name.localeCompare(b.volunteer.name));
    expect(scored[0]?.volunteer.name).toBe(seedTotals.topOverall.name);
    expect(scored[0]?.points).toBe(seedTotals.topOverall.points);
    const admin = scored.find((s) => s.volunteer.division === "administration");
    const media = scored.find((s) => s.volunteer.division === "media_design");
    expect(admin?.volunteer.name).toBe(seedTotals.topAdministration.name);
    expect(admin?.points).toBe(seedTotals.topAdministration.points);
    expect(media?.volunteer.name).toBe(seedTotals.topMediaDesign.name);
    expect(media?.points).toBe(seedTotals.topMediaDesign.points);
  });

  test("active enrollments never exceed spots and respect division", () => {
    for (const task of fixtureSeed.tasks) {
      const active = fixtureSeed.enrollments.filter((e) => e.taskId === task.id && isActiveEnrollment(e));
      expect(active.length).toBeLessThanOrEqual(task.spots);
      for (const enrollment of active) {
        const user = fixtureSeed.users.find((u) => u.id === enrollment.userId);
        expect(user?.role).toBe("volunteer");
        if (user?.role === "volunteer" && task.category !== "general") {
          expect(user.division).toBe(task.category);
        }
      }
    }
  });

  test("at most one non-withdrawn enrollment per volunteer per task", () => {
    const keys = new Set<string>();
    for (const enrollment of fixtureSeed.enrollments) {
      if (enrollment.state === "withdrawn") continue;
      const key = `${enrollment.taskId}:${enrollment.userId}`;
      expect(keys.has(key)).toBe(false);
      keys.add(key);
    }
  });

  test("A7 on-hold projects have no active enrollments on their tasks", () => {
    for (const project of fixtureSeed.projects.filter((p) => p.status === "on_hold")) {
      expect(takesEnrollments(project)).toBe(false);
      const taskIds = new Set(fixtureSeed.tasks.filter((t) => t.projectId === project.id).map((t) => t.id));
      const active = fixtureSeed.enrollments.filter((e) => taskIds.has(e.taskId) && isActiveEnrollment(e));
      expect(active).toHaveLength(0);
    }
  });

  test("A8 cancelled tasks stay backlog cancelled and A9 cancelled work is present", () => {
    const cancelled = fixtureSeed.tasks.filter(isCancelled);
    expect(cancelled.length).toBeGreaterThan(0);
    for (const task of cancelled) {
      expect(task.status).toBe("backlog");
      expect(task.backlogReason).toBe("cancelled");
      expect(acceptsEnrollment(task)).toBe(false);
    }
    expect(fixtureSeed.projects.some((p) => p.status === "cancelled")).toBe(true);
  });

  test("seed usernames include an admin and a volunteer for local sign-in", () => {
    const reza = fixtureSeed.users.find((user) => user.username === "reza");
    const ayu = fixtureSeed.users.find((user) => user.username === "ayu.lestari");
    expect(reza?.role).toBe("admin");
    expect(ayu?.role).toBe("volunteer");
    expect(ayu?.archivedAt).toBeNull();
  });

  test("confirmed enrollments carry frozen points and schema pairing", () => {
    for (const enrollment of fixtureSeed.enrollments) {
      if (enrollment.state === "confirmed") {
        expect(enrollment.confirmedPoints).not.toBeNull();
        expect(enrollment.reviewedAt).not.toBeNull();
        expect(enrollment.reviewedBy).not.toBeNull();
      } else {
        expect(enrollment.confirmedPoints).toBeNull();
      }
    }
  });
});
