import { randomUUID } from "node:crypto";
import { env } from "node:process";
import { createClient, type Client } from "@libsql/client";
import { and, eq, inArray } from "drizzle-orm";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { closeTab, openTab, type OpenTab } from "@kui/core/workspace";
import type { Clock, UserId } from "@kui/core/shared";
import type { Backend } from "../../data/backend";
import { systemClock } from "../../clock";
import { toEnrollment, toFailure, toOpenTab, toProject, toRecentView, toTask, toUser } from "./rows";
import * as schema from "./schema";

export type Database = LibSQLDatabase<typeof schema>;

export const connect = (client: Client): Database => drizzle(client, { schema });

const replaceUserTabs = async (db: Database, userId: UserId, tabs: readonly OpenTab[]) => {
  await db.delete(schema.openTabs).where(eq(schema.openTabs.userId, userId));
  if (tabs.length > 0) await db.insert(schema.openTabs).values([...tabs]);
};

export const databaseBackend = (db: Database, clock: Clock): Backend => {
  const allUsers = async () => (await db.select().from(schema.users)).map(toUser);
  const allProjects = async () => (await db.select().from(schema.projects)).map(toProject);
  const allTasks = async () => (await db.select().from(schema.tasks)).map(toTask);
  const allEnrollments = async () => (await db.select().from(schema.enrollments)).map(toEnrollment);
  return {
    clock,
    ids: { next: (prefix) => `${prefix}-${randomUUID()}` },
    snapshot: {
      load: async () => {
        const [users, projects, tasks, enrollments] = await Promise.all([
          allUsers(),
          allProjects(),
          allTasks(),
          allEnrollments(),
        ]);
        return { users, projects, tasks, enrollments };
      },
    },
    users: {
      all: allUsers,
      byId: async (id) =>
        (await db.select().from(schema.users).where(eq(schema.users.id, id))).map(toUser)[0] ?? null,
      save: async (user) => {
        await db.insert(schema.users).values(user).onConflictDoUpdate({ target: schema.users.id, set: user });
      },
    },
    projects: {
      all: allProjects,
      byId: async (id) =>
        (await db.select().from(schema.projects).where(eq(schema.projects.id, id))).map(toProject)[0] ?? null,
      save: async (project) => {
        await db
          .insert(schema.projects)
          .values(project)
          .onConflictDoUpdate({ target: schema.projects.id, set: project });
      },
      remove: async (ids) => {
        if (ids.length === 0) return;
        const taskIds = (
          await db
            .select({ id: schema.tasks.id })
            .from(schema.tasks)
            .where(inArray(schema.tasks.projectId, [...ids]))
        ).map((row) => row.id);
        await db.transaction(async (tx) => {
          if (taskIds.length > 0) {
            await tx.delete(schema.enrollments).where(inArray(schema.enrollments.taskId, taskIds));
            await tx
              .delete(schema.recentViews)
              .where(and(eq(schema.recentViews.kind, "task"), inArray(schema.recentViews.refId, taskIds)));
            await tx
              .delete(schema.openTabs)
              .where(and(eq(schema.openTabs.kind, "task"), inArray(schema.openTabs.refId, taskIds)));
            await tx.delete(schema.tasks).where(inArray(schema.tasks.id, taskIds));
          }
          await tx
            .delete(schema.recentViews)
            .where(and(eq(schema.recentViews.kind, "project"), inArray(schema.recentViews.refId, [...ids])));
          await tx
            .delete(schema.openTabs)
            .where(and(eq(schema.openTabs.kind, "project"), inArray(schema.openTabs.refId, [...ids])));
          await tx.delete(schema.projects).where(inArray(schema.projects.id, [...ids]));
        });
      },
    },
    tasks: {
      all: allTasks,
      byId: async (id) =>
        (await db.select().from(schema.tasks).where(eq(schema.tasks.id, id))).map(toTask)[0] ?? null,
      byProject: async (id) =>
        (await db.select().from(schema.tasks).where(eq(schema.tasks.projectId, id))).map(toTask),
      save: async (task) => {
        await db.insert(schema.tasks).values(task).onConflictDoUpdate({ target: schema.tasks.id, set: task });
      },
      remove: async (ids) => {
        if (ids.length === 0) return;
        await db.batch([
          db.delete(schema.enrollments).where(inArray(schema.enrollments.taskId, [...ids])),
          db
            .delete(schema.recentViews)
            .where(and(eq(schema.recentViews.kind, "task"), inArray(schema.recentViews.refId, [...ids]))),
          db
            .delete(schema.openTabs)
            .where(and(eq(schema.openTabs.kind, "task"), inArray(schema.openTabs.refId, [...ids]))),
          db.delete(schema.tasks).where(inArray(schema.tasks.id, [...ids])),
        ]);
      },
    },
    enrollments: {
      all: allEnrollments,
      byTask: async (id) =>
        (await db.select().from(schema.enrollments).where(eq(schema.enrollments.taskId, id))).map(
          toEnrollment,
        ),
      byUser: async (id) =>
        (await db.select().from(schema.enrollments).where(eq(schema.enrollments.userId, id))).map(
          toEnrollment,
        ),
      save: async (enrollment) => {
        await db
          .insert(schema.enrollments)
          .values(enrollment)
          .onConflictDoUpdate({ target: schema.enrollments.id, set: enrollment });
      },
    },
    recentViews: {
      byUser: async (id) =>
        (await db.select().from(schema.recentViews).where(eq(schema.recentViews.userId, id))).map(
          toRecentView,
        ),
      save: async (view) => {
        await db
          .insert(schema.recentViews)
          .values(view)
          .onConflictDoUpdate({
            target: [schema.recentViews.userId, schema.recentViews.kind, schema.recentViews.refId],
            set: { viewedAt: view.viewedAt },
          });
      },
    },
    openTabs: {
      byUser: async (id) =>
        (await db.select().from(schema.openTabs).where(eq(schema.openTabs.userId, id)))
          .map(toOpenTab)
          .sort((a, b) => a.position - b.position),
      save: async (tab) => {
        const current = (
          await db.select().from(schema.openTabs).where(eq(schema.openTabs.userId, tab.userId))
        ).map(toOpenTab);
        await replaceUserTabs(db, tab.userId, openTab(current, tab));
      },
      remove: async (userId, ref) => {
        const current = (
          await db.select().from(schema.openTabs).where(eq(schema.openTabs.userId, userId))
        ).map(toOpenTab);
        await replaceUserTabs(db, userId, closeTab(current, userId, ref));
      },
    },
    signInFailures: {
      byUsername: async (username) =>
        (
          await db.select().from(schema.signInFailures).where(eq(schema.signInFailures.username, username))
        ).map(toFailure),
      add: async (failure) => {
        await db.insert(schema.signInFailures).values(failure);
      },
      clear: async (username) => {
        await db.delete(schema.signInFailures).where(eq(schema.signInFailures.username, username));
      },
    },
  };
};

export const tursoClient = (): Client => {
  const url = env["TURSO_DATABASE_URL"];
  if (url === undefined || url === "") throw new Error("TURSO_DATABASE_URL is not set");
  const authToken = env["TURSO_AUTH_TOKEN"];
  return createClient(authToken === undefined || authToken === "" ? { url } : { url, authToken });
};

export const tursoDatabase = (): Database => connect(tursoClient());

export const tursoBackend = (): Backend => databaseBackend(tursoDatabase(), systemClock);
