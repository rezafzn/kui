import { describe, expect, test } from "vitest";
import { purgeCronGet } from "./index";

describe("deploy entry", () => {
  test("exports the purge cron handler", () => {
    expect(purgeCronGet).toBeTypeOf("function");
  });
});
