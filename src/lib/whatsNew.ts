/**
 * What's new: one entry per day, newest first, read from `whatsNew.json`.
 *
 * The file is edited by hand and committed with the work it describes, so it is checked
 * as it loads: a typo there fails the test that loads it (`whatsNew.test.ts`), not a
 * reader's screen.
 */
import { z } from "zod";
import data from "./whatsNew.json";

/** A real calendar day written `YYYY-MM-DD`: not `2026-02-30`. */
function isRealDay(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

const ReleaseSchema = z.object({
  /** The day it went live. */
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "must be written YYYY-MM-DD")
    .refine(isRealDay, "is not a real day"),
  /** What changed, in plain words, one line each, in English and Portuguese. */
  items: z
    .array(
      z
        .object({
          en: z.string().trim().min(1),
          pt: z.string().trim().min(1),
        })
        .strict(),
    )
    .min(1),
});

export type Release = z.infer<typeof ReleaseSchema>;

/** The entries, checked: throws naming the first one that is wrong, or out of order. */
export function parseReleases(value: unknown): Release[] {
  const parsed = z.array(ReleaseSchema).safeParse(value);
  if (!parsed.success) {
    const problem = parsed.error.issues[0];
    const where = problem === undefined ? "" : ` (${problem.path.join(".")}: ${problem.message})`;
    throw new Error(`What's new is not valid${where}`);
  }
  const releases = parsed.data;
  releases.forEach((release, at) => {
    const before = releases[at - 1];
    if (before !== undefined && release.date >= before.date) {
      throw new Error(
        `What's new, entry ${at + 1} (${release.date}) is not older than the one above it: one entry per day, newest first`,
      );
    }
  });
  return releases;
}

/** Every release, newest first. */
export const RELEASES: readonly Release[] = parseReleases(data);
