import { bin, type Command } from "./harness.ts";

export const depcruise: Command = bin("depcruise", "src", "--config", "tools/config/dependency-cruiser.cjs");
