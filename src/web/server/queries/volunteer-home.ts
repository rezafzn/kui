import type { Snapshot } from "@kui/core/admin";
import { isEnrollable } from "@kui/core/enrollment";
import { activeVolunteers, type Division, type Position, type Volunteer } from "@kui/core/people";
import { competitionRank, performancePoints } from "@kui/core/points";
import {
  goalPoints,
  goalStatus,
  takesEnrollments,
  type GoalStatus,
  type Project,
  type ProjectStatus,
  type ProjectType,
} from "@kui/core/projects";
import {
  daysBetween,
  membershipYear,
  type LocalDate,
  type ProjectId,
  type TaskId,
  type UserId,
} from "@kui/core/shared";
import {
  isCancelled,
  volunteerColumn,
  type Task,
  type TaskCategory,
  type TaskStatus,
  type VolunteerColumn,
} from "@kui/core/tasks";
import { volunteerRead } from "./read";

export interface VolunteerHomeProfile {
  readonly id: UserId;
  readonly name: string;
  readonly username: string;
  readonly email: string;
  readonly nim: string | null;
  readonly division: Division;
  readonly position: Position;
}

export interface VolunteerHomeSummary {
  readonly profile: VolunteerHomeProfile;
  readonly points: number;
  readonly overallRank: number;
  readonly divisionRank: number;
  readonly today: LocalDate;
}

export interface VolunteerHomeNextTask {
  readonly id: TaskId;
  readonly title: string;
  readonly projectId: ProjectId;
  readonly projectTitle: string;
  readonly category: TaskCategory;
  readonly status: TaskStatus;
  readonly column: VolunteerColumn;
  readonly dueOn: LocalDate;
  readonly daysLeft: number;
  readonly points: number;
}

export interface VolunteerHomeProject {
  readonly id: ProjectId;
  readonly title: string;
  readonly type: ProjectType;
  readonly status: ProjectStatus;
  readonly startsOn: LocalDate;
  readonly endsOn: LocalDate;
  readonly confirmed: number;
  readonly inReview: number;
  readonly enrolled: number;
  readonly progress: number | null;
  readonly goalStatus: GoalStatus;
}

export interface VolunteerHomeOpenProject {
  readonly id: ProjectId;
  readonly title: string;
  readonly type: ProjectType;
  readonly status: ProjectStatus;
  readonly startsOn: LocalDate;
  readonly endsOn: LocalDate;
  readonly openTasks: number;
}

export interface VolunteerHomeGoals {
  readonly achieved: number;
  readonly inProgress: number;
  readonly notAchieved: number;
}

export interface VolunteerHome {
  readonly summary: VolunteerHomeSummary;
  readonly nextTasks: readonly VolunteerHomeNextTask[];
  readonly projects: readonly VolunteerHomeProject[];
  readonly openEnrollment: readonly VolunteerHomeOpenProject[];
  readonly goals: VolunteerHomeGoals;
}

const involved = (snapshot: Snapshot, viewer: Volunteer, project: Project): boolean =>
  snapshot.tasks.some(
    (task) =>
      task.projectId === project.id &&
      snapshot.enrollments.some(
        (enrollment) =>
          enrollment.taskId === task.id &&
          enrollment.userId === viewer.id &&
          enrollment.state !== "withdrawn",
      ),
  );

const canTake = (snapshot: Snapshot, viewer: Volunteer, task: Task, project: Project): boolean => {
  if (task.projectId !== project.id) return false;
  if (task.category !== "general" && task.category !== viewer.division) return false;
  const taken = snapshot.enrollments.some(
    (enrollment) =>
      enrollment.taskId === task.id && enrollment.userId === viewer.id && enrollment.state !== "withdrawn",
  );
  return !taken && isEnrollable(task, project, snapshot.enrollments);
};

const summaryOf = (snapshot: Snapshot, viewer: Volunteer, today: LocalDate): VolunteerHomeSummary => {
  const period = membershipYear(today);
  const field = activeVolunteers(snapshot.users).map((volunteer) => ({
    volunteer,
    points: performancePoints(
      snapshot.enrollments.filter((enrollment) => enrollment.userId === volunteer.id),
      period,
    ),
  }));
  const points = performancePoints(
    snapshot.enrollments.filter((enrollment) => enrollment.userId === viewer.id),
    period,
  );
  return {
    profile: {
      id: viewer.id,
      name: viewer.name,
      username: viewer.username,
      email: viewer.email,
      nim: viewer.nim,
      division: viewer.division,
      position: viewer.position,
    },
    points,
    overallRank: competitionRank(
      points,
      field.map((row) => row.points),
    ),
    divisionRank: competitionRank(
      points,
      field.filter((row) => row.volunteer.division === viewer.division).map((row) => row.points),
    ),
    today,
  };
};

const nextTasksOf = (snapshot: Snapshot, viewer: Volunteer, today: LocalDate): VolunteerHomeNextTask[] =>
  snapshot.enrollments
    .filter((enrollment) => enrollment.userId === viewer.id && enrollment.state === "enrolled")
    .flatMap((enrollment) => {
      const task = snapshot.tasks.find((candidate) => candidate.id === enrollment.taskId);
      if (task === undefined || isCancelled(task) || task.status === "finished") return [];
      return [task];
    })
    .sort((a, b) => daysBetween(today, a.dueOn) - daysBetween(today, b.dueOn) || a.position - b.position)
    .map((task) => ({
      id: task.id,
      title: task.title,
      projectId: task.projectId,
      projectTitle: snapshot.projects.find((project) => project.id === task.projectId)?.title ?? "",
      category: task.category,
      status: task.status,
      column: volunteerColumn(task),
      dueOn: task.dueOn,
      daysLeft: daysBetween(today, task.dueOn),
      points: task.points,
    }));

const projectsOf = (snapshot: Snapshot, viewer: Volunteer): VolunteerHomeProject[] =>
  snapshot.projects
    .filter((project) => project.status !== "cancelled" && involved(snapshot, viewer, project))
    .flatMap((project) => {
      const points = goalPoints({
        projectId: project.id,
        userId: viewer.id,
        tasks: snapshot.tasks,
        enrollments: snapshot.enrollments,
      });
      const status = goalStatus({ project, ...points });
      if (status === null) return [];
      const earned = points.confirmed + points.inReview + points.enrolled;
      return [
        {
          id: project.id,
          title: project.title,
          type: project.type,
          status: project.status,
          startsOn: project.startsOn,
          endsOn: project.endsOn,
          confirmed: points.confirmed,
          inReview: points.inReview,
          enrolled: points.enrolled,
          progress: project.pointsTarget === 0 ? null : Math.min(1, earned / project.pointsTarget),
          goalStatus: status,
        },
      ];
    })
    .sort((a, b) => a.endsOn.localeCompare(b.endsOn) || a.title.localeCompare(b.title));

const openEnrollmentOf = (snapshot: Snapshot, viewer: Volunteer): VolunteerHomeOpenProject[] =>
  snapshot.projects
    .filter(takesEnrollments)
    .flatMap((project) => {
      const openTasks = snapshot.tasks.filter((task) => canTake(snapshot, viewer, task, project)).length;
      if (openTasks === 0) return [];
      return [
        {
          id: project.id,
          title: project.title,
          type: project.type,
          status: project.status,
          startsOn: project.startsOn,
          endsOn: project.endsOn,
          openTasks,
        },
      ];
    })
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn) || a.title.localeCompare(b.title));

const goalsOf = (projects: readonly VolunteerHomeProject[]): VolunteerHomeGoals => ({
  achieved: projects.filter((project) => project.goalStatus === "achieved").length,
  inProgress: projects.filter(
    (project) => project.goalStatus === "on_track" || project.goalStatus === "enroll_more",
  ).length,
  notAchieved: projects.filter((project) => project.goalStatus === "not_achieved").length,
});

export const loadVolunteerHomeSummary = () =>
  volunteerRead(({ snapshot, viewer, today }) => summaryOf(snapshot, viewer, today));

export const loadVolunteerHomeNextTasks = () =>
  volunteerRead(({ snapshot, viewer, today }) => nextTasksOf(snapshot, viewer, today));

export const loadVolunteerHomeProjects = () =>
  volunteerRead(({ snapshot, viewer }) => projectsOf(snapshot, viewer));

export const loadVolunteerHomeOpenEnrollment = () =>
  volunteerRead(({ snapshot, viewer }) => openEnrollmentOf(snapshot, viewer));

export const loadVolunteerHomeGoals = () =>
  volunteerRead(({ snapshot, viewer }) => goalsOf(projectsOf(snapshot, viewer)));

export const loadVolunteerHome = () =>
  volunteerRead(({ snapshot, viewer, today }) => {
    const projects = projectsOf(snapshot, viewer);
    return {
      summary: summaryOf(snapshot, viewer, today),
      nextTasks: nextTasksOf(snapshot, viewer, today),
      projects,
      openEnrollment: openEnrollmentOf(snapshot, viewer),
      goals: goalsOf(projects),
    };
  });
