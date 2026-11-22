/**
 * Keeps the docs Claude loads honest: every rule file's `paths:` still points at real
 * files, and no doc grows past its limit (`.claude/rules/docs.md`).
 */
import { globSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const RULES = join(ROOT, ".claude/rules");

const LIMITS = { claude: 80, agents: 100, rule: 60, roadmap: 120 };

const lineCount = (path: string) => readFileSync(path, "utf8").trimEnd().split("\n").length;

const skipped = (path: string | { name: string }) =>
  /(^|[\\/])(node_modules|\.git|worktrees|dist)$/.test(typeof path === "string" ? path : path.name);

function pathsOf(text: string): string[] {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  return [...front.matchAll(/^\s*-\s*"([^"]+)"\s*$/gm)].map((m) => m[1] as string);
}

const rules = readdirSync(RULES)
  .filter((f) => f.endsWith(".md"))
  .map((f) => ({ name: f.replace(/\.md$/, ""), path: join(RULES, f) }));

describe("rule files", () => {
  it.each(rules)("$name scopes itself with paths: that all match a file", ({ path }) => {
    const paths = pathsOf(readFileSync(path, "utf8"));
    expect(paths.length).toBeGreaterThan(0);
    const missing = paths.filter((p) => globSync(p, { cwd: ROOT, exclude: skipped }).length === 0);
    expect(missing).toEqual([]);
  });

  it.each(rules)(`$name is at most ${LIMITS.rule} lines`, ({ path }) => {
    expect(lineCount(path)).toBeLessThanOrEqual(LIMITS.rule);
  });
});

describe("top-level docs", () => {
  it(`CLAUDE.md is at most ${LIMITS.claude} lines`, () => {
    expect(lineCount(join(ROOT, "CLAUDE.md"))).toBeLessThanOrEqual(LIMITS.claude);
  });

  it(`AGENTS.md is at most ${LIMITS.agents} lines`, () => {
    expect(lineCount(join(ROOT, "AGENTS.md"))).toBeLessThanOrEqual(LIMITS.agents);
  });

  it(`docs/ROADMAP.md is at most ${LIMITS.roadmap} lines`, () => {
    expect(lineCount(join(ROOT, "docs/ROADMAP.md"))).toBeLessThanOrEqual(LIMITS.roadmap);
  });
});
