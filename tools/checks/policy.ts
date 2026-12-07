import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  exists,
  globToRegExp,
  matchesAny,
  read,
  section,
  tableRows,
  walk,
  type Check,
  type Context,
  type Failures,
} from "./context.ts";

type Ownership = Readonly<Record<string, { readonly owner: string; readonly paths: readonly string[] }>>;

interface PullRequestEvent {
  readonly pull_request?: {
    readonly title?: string;
    readonly body?: string | null;
    readonly number?: number;
  };
}

const git = (root: string, args: readonly string[]): string =>
  execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

const baseRef = ({ env }: Context): string => env["KUI_BASE_REF"] ?? env["GITHUB_BASE_REF"] ?? "main";

const branch = ({ env, root }: Context): string =>
  env["KUI_BRANCH"] ?? env["GITHUB_HEAD_REF"] ?? git(root, ["rev-parse", "--abbrev-ref", "HEAD"]).trim();

const baseOwnership = (context: Context): Ownership | null => {
  const path = context.env["KUI_BASE_OWNERSHIP"];
  if (path === "absent") return null;
  if (path !== undefined) return JSON.parse(readFileSync(path, "utf8")) as Ownership;
  try {
    return JSON.parse(git(context.root, ["show", `origin/${baseRef(context)}:ownership.json`])) as Ownership;
  } catch {
    return null;
  }
};

const headOwnership = ({ root }: Context): Ownership | null =>
  exists(root, "ownership.json") ? (JSON.parse(read(root, "ownership.json")) as Ownership) : null;

export const changedFiles = (context: Context): string[] => {
  const path = context.env["KUI_CHANGED_FILES"];
  const raw =
    path !== undefined
      ? readFileSync(path, "utf8")
      : git(context.root, ["diff", "--name-only", `origin/${baseRef(context)}...HEAD`]);
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
};

const pullRequest = ({ env }: Context): PullRequestEvent["pull_request"] => {
  const path = env["KUI_EVENT"] ?? env["GITHUB_EVENT_PATH"];
  if (path === undefined) return undefined;
  return (JSON.parse(readFileSync(path, "utf8")) as PullRequestEvent).pull_request;
};

const commitlint = (root: string, message: string): { ok: boolean; output: string } => {
  const result = spawnSync(
    join(root, "node_modules/.bin/commitlint"),
    ["--config", join(root, "tools/config/commitlint.config.mjs")],
    { cwd: root, input: message, encoding: "utf8" },
  );
  return { ok: result.status === 0, output: `${result.stdout}${result.stderr}` };
};

const branchPattern = /^(claude|antigravity|reza|cursor)\/[a-z0-9-]+$/;

export const branchName: Check = {
  id: "branch-name",
  run: (context) => {
    const name = branch(context);
    const failures: Failures = [];
    if (!branchPattern.test(name)) failures.push(`${name} does not match <agent>/<folder>`);
    const ownership = baseOwnership(context) ?? headOwnership(context);
    if (ownership === null || !(name in ownership)) failures.push(`${name} is not a key in ownership.json`);
    return failures;
  },
};

const bootstrapFiles = ["ownership.json", ".github/rulesets/main.json"];

export const ownedPaths: Check = {
  id: "owned-paths",
  run: (context) => {
    const changed = changedFiles(context);
    const ownership = baseOwnership(context);
    if (ownership === null) {
      return bootstrapFiles
        .filter((file) => !changed.includes(file))
        .map((file) => `main has no ownership.json, so this pull request must add ${file}`);
    }
    const name = branch(context);
    const entry = ownership[name];
    if (entry === undefined) return [`${name} owns no paths in ownership.json on main`];
    const ownsChangedManifest = changed.some(
      (file) => file.endsWith("package.json") && matchesAny(file, entry.paths),
    );
    return changed
      .filter((file) => !matchesAny(file, entry.paths))
      .filter((file) => !(file === "pnpm-lock.yaml" && ownsChangedManifest))
      .map((file) => `${file} is outside the paths ${name} owns`);
  },
};

const literalPrefix = (glob: string): string => {
  const wildcard = glob.search(/[*?]/);
  return wildcard === -1 ? glob : glob.slice(0, wildcard);
};

const overlaps = (a: string, b: string): boolean => {
  const aLiteral = !/[*?]/.test(a);
  const bLiteral = !/[*?]/.test(b);
  if (aLiteral && bLiteral) return a === b;
  if (aLiteral) return globToRegExp(b).test(a);
  if (bLiteral) return globToRegExp(a).test(b);
  const pa = literalPrefix(a);
  const pb = literalPrefix(b);
  return pa.startsWith(pb) || pb.startsWith(pa);
};

export const ownershipDisjoint: Check = {
  id: "ownership-disjoint",
  run: (context) => {
    const ownership = headOwnership(context);
    if (ownership === null) return ["ownership.json is missing"];
    const entries = Object.entries(ownership);
    const failures: Failures = [];
    entries.forEach(([first, a], index) => {
      for (const [second, b] of entries.slice(index + 1)) {
        for (const pa of a.paths) {
          for (const pb of b.paths) {
            if (overlaps(pa, pb)) failures.push(`${first} (${pa}) overlaps ${second} (${pb})`);
          }
        }
      }
    });
    return failures;
  },
};

const githubApi = async (context: Context, path: string): Promise<unknown> => {
  const token = context.env["GITHUB_TOKEN"];
  const repository = context.env["GITHUB_REPOSITORY"];
  if (token === undefined || repository === undefined) {
    throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  }
  const response = await fetch(`https://api.github.com/repos/${repository}${path}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`GET ${path} returned ${String(response.status)}`);
  return response.json();
};

export const onePrPerBranch: Check = {
  id: "one-pr-per-branch",
  run: async (context) => {
    const path = context.env["KUI_OPEN_PRS"];
    const owner = (context.env["GITHUB_REPOSITORY"] ?? "").split("/")[0] ?? "";
    const prs =
      path !== undefined
        ? (JSON.parse(readFileSync(path, "utf8")) as unknown[])
        : ((await githubApi(
            context,
            `/pulls?state=open&per_page=100&head=${encodeURIComponent(`${owner}:${branch(context)}`)}`,
          )) as unknown[]);
    return prs.length > 1
      ? [`${branch(context)} has ${String(prs.length)} open pull requests; one is allowed`]
      : [];
  },
};

interface JsonObject {
  readonly [key: string]: Json;
}

type Json = null | boolean | number | string | readonly Json[] | JsonObject;

const isArray = (value: Json): value is readonly Json[] => Array.isArray(value);

const isObject = (value: Json): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sortKey = (item: Json): string =>
  isObject(item) && "type" in item ? JSON.stringify(item["type"]) : JSON.stringify(item);

const sorted = (items: readonly Json[]): Json[] =>
  [...items].sort((x, y) => sortKey(x).localeCompare(sortKey(y)));

const subsetDifferences = (expected: Json, actual: Json, path: string): string[] => {
  if (isArray(expected)) {
    if (!isArray(actual)) return [`${path} is not an array on GitHub`];
    if (expected.length !== actual.length) {
      return [`${path} has ${String(actual.length)} items on GitHub, ${String(expected.length)} in the file`];
    }
    const live = sorted(actual);
    return sorted(expected).flatMap((item, index) =>
      subsetDifferences(item, live[index] ?? null, `${path}[${String(index)}]`),
    );
  }
  if (isObject(expected)) {
    if (!isObject(actual)) return [`${path} is missing on GitHub`];
    return Object.entries(expected).flatMap(([key, value]) =>
      subsetDifferences(value, actual[key] ?? null, `${path}.${key}`),
    );
  }
  return expected === actual
    ? []
    : [`${path} is ${JSON.stringify(actual)} on GitHub, ${JSON.stringify(expected)} in the file`];
};

const hiddenFromToken = (expected: JsonObject, live: Json): JsonObject => {
  if (!isObject(live) || "bypass_actors" in live) return expected;
  console.log("[ruleset-present] bypass_actors is hidden from this token, so it is not compared");
  return Object.fromEntries(Object.entries(expected).filter(([key]) => key !== "bypass_actors"));
};

interface RulesetSummary {
  readonly id: number;
  readonly name: string;
  readonly target?: string;
}

export const rulesetPresent: Check = {
  id: "ruleset-present",
  run: async (context) => {
    const expected = JSON.parse(read(context.root, ".github/rulesets/main.json")) as JsonObject & {
      readonly name: string;
    };
    const path = context.env["KUI_LIVE_RULESET"];
    let live: Json;
    if (path !== undefined) {
      live = JSON.parse(readFileSync(path, "utf8")) as Json;
    } else {
      const list = (await githubApi(context, "/rulesets?includes_parents=false")) as RulesetSummary[];
      const match = list.find((ruleset) => ruleset.name === expected.name);
      if (match === undefined) return [`no ruleset named ${expected.name} is active on GitHub`];
      live = (await githubApi(context, `/rulesets/${String(match.id)}`)) as Json;
    }
    const comparable = hiddenFromToken(expected, live);
    return subsetDifferences(comparable, live, "ruleset");
  },
};

const commitMessages = (context: Context): string[] => {
  const path = context.env["KUI_COMMITS"];
  const raw =
    path !== undefined
      ? readFileSync(path, "utf8")
      : git(context.root, ["log", "--format=%B%x00", `origin/${baseRef(context)}..HEAD`]);
  return raw
    .split("\0")
    .map((message) => message.trim())
    .filter((message) => message !== "");
};

export const commitMsg: Check = {
  id: "commit-msg",
  run: (context) =>
    commitMessages(context).flatMap((message) => {
      const result = commitlint(context.root, `${message}\n`);
      return result.ok ? [] : [`"${message.split("\n")[0] ?? ""}" fails commitlint:\n${result.output}`];
    }),
};

export const prTitle: Check = {
  id: "pr-title",
  run: (context) => {
    const title = pullRequest(context)?.title;
    if (title === undefined) return ["no pull request title in the event"];
    const result = commitlint(context.root, `${title}\n`);
    return result.ok ? [] : [`"${title}" fails commitlint:\n${result.output}`];
  },
};

const sizePatterns = [
  /\blines? (of code|changed|added|removed|deleted)\b/i,
  /\bLOC\b/,
  /\bfiles? changed\b/i,
  /[+-]\d+\s*\/\s*[+-]\d+/,
  /\bdiff size\b/i,
];

const testFile = /\.(test\.tsx?|e2e\.ts)$/;

const relativeImport = /^\s*(?:import|export)\s+(?:type\s+)?(?:[^"'`;\n]*?\sfrom\s+)?["'](\.[^"']+)["']/gm;

const underOwner = (owner: string, file: string): boolean => file === owner || file.startsWith(`${owner}/`);

const namesInvariant = (source: string, id: string): boolean =>
  new RegExp(`\\b(?:test|it|describe)\\(\\s*["'\`]${id}\\b`).test(source);

const resolveRelative = (root: string, fromFile: string, spec: string): string | null => {
  const base = join(dirname(fromFile), spec);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}.mts`, join(base, "index.ts")];
  return candidates.find((candidate) => exists(root, candidate)) ?? null;
};

const coveredFiles = (root: string, owner: string, id: string): ReadonlySet<string> => {
  const seen = new Set<string>();
  const queue = walk(root, owner).filter(
    (file) => underOwner(owner, file) && testFile.test(file) && namesInvariant(read(root, file), id),
  );
  while (queue.length > 0) {
    const file = queue.pop();
    if (file === undefined || seen.has(file) || !underOwner(owner, file)) continue;
    seen.add(file);
    for (const match of read(root, file).matchAll(relativeImport)) {
      const spec = match[1];
      if (spec === undefined) continue;
      const resolved = resolveRelative(root, file, spec);
      if (resolved !== null && underOwner(owner, resolved) && !seen.has(resolved)) queue.push(resolved);
    }
  }
  return seen;
};

const coveredInvariants = (root: string, changed: readonly string[]): string[] => {
  const cache = new Map<string, ReadonlySet<string>>();
  const ids = new Set<string>();
  for (const row of tableRows(section(read(root, "docs/SDD.md"), /^### 7a\. /))) {
    const owner = /`([^`]+)`/.exec(row[2] ?? "")?.[1];
    if (owner === undefined) continue;
    for (const id of (row[0] ?? "").match(/INV-[A-Z]\d+a?/g) ?? []) {
      const key = `${id}\0${owner}`;
      const files = cache.get(key) ?? coveredFiles(root, owner, id);
      cache.set(key, files);
      if (changed.some((file) => files.has(file))) ids.add(id);
    }
  }
  return [...ids].sort();
};

export const prBody: Check = {
  id: "pr-body",
  run: (context) => {
    const body = pullRequest(context)?.body ?? "";
    const failures: Failures = [];
    for (const heading of ["Gates passed", "Invariants verified"]) {
      if (!new RegExp(`^#{1,6} ${heading}\\s*$`, "m").test(body))
        failures.push(`the description has no "${heading}" heading`);
    }
    for (const pattern of sizePatterns) {
      const match = pattern.exec(body);
      if (match !== null) failures.push(`the description cites size: "${match[0]}"`);
    }
    const verified =
      /^#{1,6} Invariants verified\s*$([\s\S]*?)(?=^#{1,6} |(?![\s\S]))/m.exec(body)?.[1] ?? "";
    for (const id of coveredInvariants(context.root, changedFiles(context))) {
      if (!new RegExp(`\\b${id}\\b`).test(verified))
        failures.push(`"Invariants verified" does not name ${id}, which this change covers`);
    }
    return failures;
  },
};

export const notMain: Check = {
  id: "not-main",
  run: (context) =>
    branch(context) === "main" ? ["commits on main are not allowed; work on your assigned branch"] : [],
};
