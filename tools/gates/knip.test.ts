import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { prBody } from "../checks/policy.ts";
import { coreIndex } from "./fixtures.ts";
import { bin, original, proveGate } from "./harness.ts";

const root = join(import.meta.filename, "..", "..", "..");
const commitlintConfig = join(root, "tools/config/commitlint.config.mjs");

const lintCommit = (message: string) =>
  spawnSync(join(root, "node_modules/.bin/commitlint"), ["--config", commitlintConfig], {
    cwd: root,
    input: `${message}\n`,
    encoding: "utf8",
  });

test("commitlint body-trailers-only accepts allowed trailers in any casing", () => {
  const accepted = [
    "fix: example\n\nCo-Authored-By: Agent <agent@example.com>",
    "fix: example\n\nCo-authored-by: Agent <agent@example.com>",
    "fix: example\n\nCo-Authored-By: One <a@b.com>\nCo-authored-by: Two <c@d.com>",
    "fix: example\n\nClaude-Session: session-1",
    "fix: example\n\nclaude-session: session-1",
  ];
  for (const message of accepted) {
    expect(lintCommit(message).status, message).toBe(0);
  }
  expect(lintCommit("fix: example\n\nAdds a free-form body.").status).not.toBe(0);
});

const verifiedBody = (verified: string): string =>
  `## Gates passed\n\nAll required jobs.\n\n## Invariants verified\n\n${verified}\n`;

const prBodyFailures = async (changed: readonly string[], verified: string): Promise<string[]> => {
  const dir = mkdtempSync(join(tmpdir(), "pr-body-"));
  const eventPath = join(dir, "event.json");
  const changedPath = join(dir, "changed.txt");
  writeFileSync(
    eventPath,
    `${JSON.stringify({ pull_request: { number: 1, title: "chore: tidy root config files", body: verifiedBody(verified) } })}\n`,
  );
  writeFileSync(changedPath, `${changed.join("\n")}\n`);
  try {
    return await prBody.run({
      root,
      env: { KUI_EVENT: eventPath, KUI_CHANGED_FILES: changedPath },
      args: [],
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test("pr-body skips an unrelated owner file and still requires covered behavior", async () => {
  expect(await prBodyFailures(["tools/gates/depcruise.ts"], "None touched.")).toEqual([]);
  const covered = await prBodyFailures(["tools/gates/token-values-css.test.ts"], "None touched.");
  expect(covered.some((failure) => failure.includes("INV-D1"))).toBe(true);
  expect(await prBodyFailures(["tools/gates/token-values-css.test.ts"], "INV-D1 token-values-css.")).toEqual(
    [],
  );
});

const internal = "src/core/shared/internal.ts";
const webSpec = "src/web/design-system/components/probe.e2e.ts";

test("knip fails on an unused export and accepts a web e2e spec as an entry", () => {
  proveGate({
    id: "knip",
    clean: {
      [coreIndex]: `${original(coreIndex)}\nexport { used } from "./internal";\n`,
      [internal]: "export const used = 1;\n",
      [webSpec]: [
        'import { expect, test } from "@playwright/test";',
        "",
        'test("probe", () => {',
        "  expect(1).toBe(1);",
        "});",
        "",
      ].join("\n"),
    },
    violations: [{ [internal]: "export const used = 1;\n\nexport const unused = 2;\n" }],
    commands: [bin("knip", "--config", "tools/config/knip.json")],
    marker: "Unused exports",
  });
});
