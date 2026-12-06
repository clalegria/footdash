/**
 * Loading the one file the app reads: /data/dashboard.json, whose shape is the
 * `Snapshot` type in src/model.ts. Written by the ingest; the only provider the
 * browser calls is ESPN, for live scores (src/live/).
 */
import { z } from "zod";
import type { Snapshot } from "../model.js";

export const SNAPSHOT_URL = "/data/dashboard.json";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * Checks the top-level shape of the file: the right keys, of the right kind.
 * `Snapshot` has optional fields, which zod's own object types model slightly
 * differently under `exactOptionalPropertyTypes`, so the inner rows are trusted
 * to the ingest (it writes this file from the same type).
 */
function looksLikeSnapshot(value: unknown): boolean {
  if (!isObject(value)) {
    return false;
  }
  const arrayKeys = [
    "competitions",
    "teams",
    "standings",
    "matches",
    "phases",
    "leaders",
    "sources",
    "favourites",
    "follow",
  ];
  return typeof value.generatedUtc === "string" && arrayKeys.every((k) => Array.isArray(value[k]));
}

const snapshotSchema = z.custom<Snapshot>(looksLikeSnapshot, "not a dashboard snapshot");

/** Validates parsed JSON; throws if it is not a snapshot. */
export function parseSnapshot(json: unknown): Snapshot {
  return snapshotSchema.parse(json);
}

/** Fetches and validates the snapshot. Rejects on a missing file or a bad shape. */
export async function loadSnapshot(): Promise<Snapshot> {
  const response = await fetch(SNAPSHOT_URL, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`${SNAPSHOT_URL}: HTTP ${response.status}`);
  }
  const json: unknown = await response.json();
  return parseSnapshot(json);
}
