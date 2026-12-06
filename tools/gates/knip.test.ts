import { test } from "vitest";
import { coreIndex } from "./fixtures.ts";
import { bin, original, proveGate } from "./harness.ts";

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
