const trailer = /^(Co-Authored-By|Claude-Session): \S.*$/i;

const bodyTrailersOnly = (parsed) => {
  const lines = (parsed.raw ?? "").split("\n").slice(1);
  const content = lines.filter((line) => line.trim() !== "" && !line.startsWith("#"));
  const extra = content.filter((line) => !trailer.test(line));
  return [
    extra.length === 0,
    "[commit-msg] no body; only Co-Authored-By and Claude-Session trailers may follow the subject",
  ];
};

export default {
  plugins: [{ rules: { "body-trailers-only": bodyTrailersOnly } }],
  rules: {
    "header-max-length": [2, "always", 60],
    "type-empty": [2, "never"],
    "type-case": [2, "always", "lower-case"],
    "type-enum": [2, "always", ["feat", "fix", "refactor", "test", "build", "ci", "chore", "docs"]],
    "scope-empty": [2, "always"],
    "subject-empty": [2, "never"],
    "subject-case": [2, "always", "lower-case"],
    "subject-full-stop": [2, "never", "."],
    "body-trailers-only": [2, "always"],
  },
};
