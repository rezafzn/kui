import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";
import { fileURLToPath } from "node:url";
import { check, original, proveGate } from "./harness.ts";
import { json, path } from "./policy-fixture.ts";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

const widenedBranchPatternPolicy = original("tools/checks/policy.ts").replace(
  /const branchPattern = .*;/,
  "const branchPattern = /^(claude|antigravity|reza|cursor)\\/[a-z0-9-]+$/;",
);

const base = json("base-ownership.json", {
  "claude/projects": { owner: "claude", paths: ["src/web/features/projects/**"] },
});

const run = check("branch-name", {
  KUI_BASE_OWNERSHIP: path("base-ownership.json"),
  KUI_BRANCH: "claude/projects",
});

test("branch-name fails on feature/x and on a valid name missing from ownership.json", () => {
  proveGate({
    id: "branch-name",
    clean: base,
    violations: [
      json("base-ownership.json", {
        "feature/x": { owner: "claude", paths: ["src/web/features/projects/**"] },
      }),
      json("base-ownership.json", {
        "claude/task-board": { owner: "claude", paths: ["src/web/features/task-board/**"] },
      }),
    ],
    commands: [run],
    marker: "[branch-name]",
  });
});

test("branch-name rejects feature/x even when it is registered in ownership.json", () => {
  const directory = mkdtempSync(join(tmpdir(), "kui-branch-name-"));
  const ownershipPath = join(directory, "ownership.json");
  writeFileSync(
    ownershipPath,
    `${JSON.stringify({ "feature/x": { owner: "claude", paths: ["src/web/features/projects/**"] } }, null, 2)}\n`,
  );
  const result = spawnSync(process.execPath, ["tools/checks/run.ts", "branch-name"], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      CI: "1",
      KUI_BASE_OWNERSHIP: ownershipPath,
      KUI_BRANCH: "feature/x",
    },
  });
  expect(result.status, `${result.stdout}${result.stderr}`).not.toBe(0);
  expect(`${result.stdout}${result.stderr}`).toContain("[branch-name]");
});

test("branch-name accepts reza and cursor prefixes when registered in ownership.json", () => {
  const rezaHome = json("base-ownership.json", {
    "reza/volunteer-home": { owner: "reza", paths: ["src/web/features/volunteer-home/**"] },
  });
  proveGate({
    id: "branch-name",
    clean: { ...rezaHome, "tools/checks/policy.ts": widenedBranchPatternPolicy },
    violations: [
      json("base-ownership.json", {
        "reza/volunteer-shell": { owner: "reza", paths: ["src/web/shell/VolunteerShell*"] },
      }),
    ],
    commands: [
      check("branch-name", {
        KUI_BASE_OWNERSHIP: path("base-ownership.json"),
        KUI_BRANCH: "reza/volunteer-home",
      }),
    ],
    marker: "[branch-name]",
  });

  const cursorServer = json("base-ownership.json", {
    "cursor/volunteer-server": {
      owner: "cursor",
      paths: ["src/web/server/queries/volunteer-home*"],
    },
  });
  proveGate({
    id: "branch-name",
    clean: { ...cursorServer, "tools/checks/policy.ts": widenedBranchPatternPolicy },
    violations: [
      json("base-ownership.json", {
        "cursor/volunteer-data": { owner: "cursor", paths: ["src/web/server/queries/volunteer-home*"] },
      }),
    ],
    commands: [
      check("branch-name", {
        KUI_BASE_OWNERSHIP: path("base-ownership.json"),
        KUI_BRANCH: "cursor/volunteer-server",
      }),
    ],
    marker: "[branch-name]",
  });
});
