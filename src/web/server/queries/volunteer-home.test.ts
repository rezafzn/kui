import { env } from "node:process";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type {
  VolunteerHome,
  VolunteerHomeGoals,
  VolunteerHomeNextTask,
  VolunteerHomeOpenProject,
  VolunteerHomeProject,
  VolunteerHomeSummary,
} from "./volunteer-home";

beforeEach(() => {
  vi.resetModules();
  delete env["KUI_DATA"];
  env["KUI_MOCK_VIEWER"] = "v1";
});

const load = async () => import("./volunteer-home");

const value = <T>(result: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!result.ok) throw new Error(result.error);
  return result.value;
};

describe("volunteer home queries on the mock fixtures at 2027-12-08", () => {
  test("summary reports Ayu Lestari confirmed points and ranks", async () => {
    const queries = await load();
    const summary: VolunteerHomeSummary = value(await queries.loadVolunteerHomeSummary());
    expect(summary.profile).toEqual({
      id: "v1",
      name: "Ayu Lestari",
      username: "ayu.lestari",
      email: "ayu.lestari@mhs.unj.ac.id",
      nim: "1512620001",
      division: "media_design",
      position: "ketua_media_design",
    });
    expect(summary.points).toBe(46);
    expect(summary.overallRank).toBe(1);
    expect(summary.divisionRank).toBe(1);
    expect(summary.today).toBe("2027-12-08");
  });

  test("next tasks lists Ayu enrolled unfinished work soonest due first", async () => {
    const queries = await load();
    const tasks: readonly VolunteerHomeNextTask[] = value(await queries.loadVolunteerHomeNextTasks());
    expect(tasks).toEqual([
      {
        id: "t-orientation-video",
        title: "Orientation recap video",
        projectId: "p-orientation",
        projectTitle: "International Student Orientation",
        category: "media_design",
        status: "in_progress",
        column: "in_progress",
        dueOn: "2027-12-18",
        daysLeft: 10,
        points: 20,
      },
    ]);
  });

  test("my projects omit the points target and keep goal progress", async () => {
    const queries = await load();
    const projects: readonly VolunteerHomeProject[] = value(await queries.loadVolunteerHomeProjects());
    expect(projects.map((project) => project.id)).toEqual([
      "p-gallery",
      "p-culture",
      "p-welcome",
      "p-orientation",
    ]);
    expect(projects.every((project) => !("pointsTarget" in project))).toBe(true);
    expect(projects.find((project) => project.id === "p-orientation")).toEqual({
      id: "p-orientation",
      title: "International Student Orientation",
      type: "camp",
      status: "in_progress",
      startsOn: "2027-11-08",
      endsOn: "2027-12-20",
      confirmed: 15,
      inReview: 0,
      enrolled: 20,
      progress: 35 / 40,
      goalStatus: "enroll_more",
    });
    expect(projects.find((project) => project.id === "p-culture")?.goalStatus).toBe("not_achieved");
  });

  test("open for enrollment lists projects with a task Ayu can still take", async () => {
    const queries = await load();
    const open: readonly VolunteerHomeOpenProject[] = value(await queries.loadVolunteerHomeOpenEnrollment());
    expect(open.map((project) => project.id)).toEqual([
      "p-orientation",
      "p-expo",
      "p-festival",
      "p-briefing",
    ]);
    expect(open.find((project) => project.id === "p-orientation")?.openTasks).toBe(3);
    expect(open.some((project) => project.id === "p-exchange" || project.id === "p-summit")).toBe(false);
  });

  test("project goals count achieved, in progress and not achieved", async () => {
    const queries = await load();
    const goals: VolunteerHomeGoals = value(await queries.loadVolunteerHomeGoals());
    expect(goals).toEqual({ achieved: 0, inProgress: 1, notAchieved: 3 });
  });

  test("loadVolunteerHome returns every homepage panel for the signed-in volunteer", async () => {
    const queries = await load();
    const home: VolunteerHome = value(await queries.loadVolunteerHome());
    expect(home.summary.profile.id).toBe("v1");
    expect(home.nextTasks.map((task) => task.id)).toEqual(["t-orientation-video"]);
    expect(home.projects.map((project) => project.id)).toContain("p-orientation");
    expect(home.openEnrollment.map((project) => project.id)).toContain("p-briefing");
    expect(home.goals.inProgress).toBe(1);
  });

  test("Bima Saputra sees only his own next tasks and administration openings", async () => {
    env["KUI_MOCK_VIEWER"] = "v2";
    const queries = await load();
    const home: VolunteerHome = value(await queries.loadVolunteerHome());
    expect(home.summary.profile.name).toBe("Bima Saputra");
    expect(home.summary.points).toBe(23);
    expect(home.nextTasks.map((task) => task.id)).toEqual(["t-expo-registration"]);
    expect(home.nextTasks.every((task) => task.column === "enrolled")).toBe(true);
    expect(home.openEnrollment.some((project) => project.id === "p-summit")).toBe(true);
    expect(home.projects.some((project) => project.id === "p-orientation")).toBe(true);
  });

  test("a volunteer with only withdrawn enrollments gets empty next tasks and projects", async () => {
    env["KUI_MOCK_VIEWER"] = "v22";
    const queries = await load();
    expect(value(await queries.loadVolunteerHomeNextTasks())).toEqual([]);
    expect(value(await queries.loadVolunteerHomeProjects())).toEqual([]);
    expect(value(await queries.loadVolunteerHomeGoals())).toEqual({
      achieved: 0,
      inProgress: 0,
      notAchieved: 0,
    });
    expect(value(await queries.loadVolunteerHomeOpenEnrollment()).length).toBeGreaterThan(0);
  });

  test("an admin viewer is refused", async () => {
    delete env["KUI_MOCK_VIEWER"];
    const queries = await load();
    expect(await queries.loadVolunteerHome()).toEqual({ ok: false, error: "unauthorized" });
    expect(await queries.loadVolunteerHomeSummary()).toEqual({ ok: false, error: "unauthorized" });
  });

  test("the turso source without credentials reports unavailable", async () => {
    env["KUI_DATA"] = "turso";
    const queries = await load();
    expect(await queries.loadVolunteerHome()).toEqual({ ok: false, error: "unavailable" });
  });
});
