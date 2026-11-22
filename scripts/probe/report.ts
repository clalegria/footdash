/**
 * The probe's results and their Markdown rendering. Pure: no I/O here.
 */

/** One thing we tried for one competition: fixtures, standings, scorers… */
export type Check =
  | { status: "ok"; count: number; note?: string }
  | { status: "fail"; error: string }
  | { status: "skip"; reason: string };

export type ProviderResult = {
  competitionId: string;
  competitionName: string;
  tier: string;
  /** The season the provider calls current, e.g. "2026-27 English Premier League". */
  season?: string | undefined;
  checks: Record<string, Check>;
};

export type ProviderSection = {
  provider: string;
  /** Why the whole provider was skipped (e.g. no API key), if it was. */
  skipped?: string;
  columns: string[];
  results: ProviderResult[];
  requests: number;
  notes: string[];
};

export function ok(count: number, note?: string): Check {
  return note === undefined ? { status: "ok", count } : { status: "ok", count, note };
}

export function fail(error: string): Check {
  return { status: "fail", error };
}

export function skip(reason: string): Check {
  return { status: "skip", reason };
}

/** A table cell: "✓ 20", "✓ 0", "✗ HTTP 404", "– n/a". Pipes are escaped for Markdown. */
export function formatCheck(check: Check | undefined): string {
  if (check === undefined) return "";
  let text: string;
  if (check.status === "ok") {
    text = check.note === undefined ? `✓ ${check.count}` : `✓ ${check.count} (${check.note})`;
  } else if (check.status === "fail") {
    text = `✗ ${check.error}`;
  } else {
    text = `– ${check.reason}`;
  }
  return text.replaceAll("|", "\\|").replaceAll("\n", " ").slice(0, 80);
}

export function renderSection(section: ProviderSection): string {
  const lines = [`## ${section.provider}`, ""];
  if (section.skipped !== undefined) {
    lines.push(`Skipped: ${section.skipped}`, "");
    return lines.join("\n");
  }
  const header = ["Competition", "Tier", "Season", ...section.columns];
  lines.push(`| ${header.join(" | ")} |`);
  lines.push(`|${header.map(() => "---").join("|")}|`);
  for (const result of section.results) {
    const cells = [
      result.competitionName,
      result.tier,
      result.season ?? "",
      ...section.columns.map((column) => formatCheck(result.checks[column])),
    ];
    lines.push(`| ${cells.join(" | ")} |`);
  }
  lines.push("", `Requests used: ${section.requests}`);
  for (const note of section.notes) {
    lines.push(`- ${note}`);
  }
  lines.push("");
  return lines.join("\n");
}
