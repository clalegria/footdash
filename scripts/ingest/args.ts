/**
 * Reads the command line of `pnpm ingest`. Pure: argv is passed in, nothing is exited here.
 *
 *   pnpm ingest                          full fetch of every Tier A/B competition
 *   pnpm ingest --local                  no network: re-apply config to the previous snapshot
 *   pnpm ingest --competitions a,b       fetch only these; the rest is carried over untouched
 *   pnpm ingest --only goals             fetch only one kind of data, on the previous snapshot
 *   pnpm ingest --only goals --competitions a,b
 *   pnpm ingest --only highlights        fetch only the YouTube channels, then match highlights
 *   pnpm ingest --only highlights --competitions a,b   only channels that cover one of these
 *   pnpm ingest --full-history           every Tier C cup refetches its whole season, once
 *   pnpm ingest --full-history --competitions a,b
 */
import type { Parsed } from "./types.js";

/**
 * The kinds of data `--only` can fetch on their own. Every new kind of data gets an
 * `--only <kind>` that runs on the previous snapshot: add its name here and its
 * function to ONLY_RUNNERS in index.ts (the compiler insists on both).
 */
export const ONLY_KINDS = ["goals", "highlights"] as const;

export type OnlyKind = (typeof ONLY_KINDS)[number];

export type IngestArgs = {
  /** --local: no network at all. */
  local: boolean;
  /** --competitions: ids to fetch; null = all. */
  competitions: string[] | null;
  /** --only: the one kind of data to fetch; null = everything. */
  only: OnlyKind | null;
  /** --full-history: every Tier C cup fetched in this run refetches its whole season. */
  fullHistory: boolean;
};

function isOnlyKind(value: string): value is OnlyKind {
  return ONLY_KINDS.some((kind) => kind === value);
}

function fail(error: string): Parsed<IngestArgs> {
  return { ok: false, error };
}

export function parseArgs(argv: string[]): Parsed<IngestArgs> {
  let local = false;
  let fullHistory = false;
  let competitionsValue: string | null = null;
  let onlyValue: string | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    // "--flag value" or "--flag=value".
    const eq = arg.indexOf("=");
    const name = eq === -1 ? arg : arg.slice(0, eq);
    const inline = eq === -1 ? null : arg.slice(eq + 1);

    if (arg === "--") continue; // some runners put it before the flags
    if (name === "--local") {
      if (inline !== null) return fail("--local takes no value");
      local = true;
    } else if (name === "--full-history") {
      if (inline !== null) return fail("--full-history takes no value");
      fullHistory = true;
    } else if (name === "--competitions" || name === "--only") {
      let value = inline;
      if (value === null) {
        value = argv[i + 1] ?? null;
        i += 1;
      }
      if (value === null || value === "" || value.startsWith("--")) {
        return fail(`${name} needs a value`);
      }
      if (name === "--competitions") competitionsValue = value;
      else onlyValue = value;
    } else {
      return fail(
        `unknown option: ${arg} (use --local, --competitions <ids>, --only <kind>, --full-history)`,
      );
    }
  }

  let competitions: string[] | null = null;
  if (competitionsValue !== null) {
    competitions = competitionsValue
      .split(",")
      .map((id) => id.trim())
      .filter((id) => id !== "");
    if (competitions.length === 0) return fail("--competitions needs at least one id");
  }

  let only: OnlyKind | null = null;
  if (onlyValue !== null) {
    if (!isOnlyKind(onlyValue)) {
      return fail(`unknown --only kind: ${onlyValue} (known: ${ONLY_KINDS.join(", ")})`);
    }
    only = onlyValue;
  }

  if (local && (only !== null || competitions !== null)) {
    return fail("--local fetches nothing, so it cannot be combined with --only or --competitions");
  }

  if (fullHistory && local) {
    return fail("--full-history needs the network, so it cannot be combined with --local");
  }
  if (fullHistory && only !== null) {
    return fail("--full-history refetches cups, so it cannot be combined with --only");
  }

  return { ok: true, data: { local, competitions, only, fullHistory } };
}

/** The ids that are not in `known`, for an "unknown competition" error. */
export function unknownIds(ids: string[], known: string[]): string[] {
  return ids.filter((id) => !known.includes(id));
}
