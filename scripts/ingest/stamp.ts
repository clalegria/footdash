/**
 * Stamps a snapshot just before it is written: checkedUtc is always this run's time, and
 * generatedUtc stays at the last data change. Pure.
 */
import type { Snapshot } from "../../src/model.js";

/** JSON with object keys sorted, so two equal snapshots give the same text whatever their key order. */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return item;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(item).sort()) {
      sorted[key] = (item as Record<string, unknown>)[key];
    }
    return sorted;
  });
}

/** The snapshot without the three fields that change on every run. */
function withoutRunTimes(snapshot: Snapshot): Snapshot {
  const { checkedUtc: _checked, ...rest } = snapshot;
  return {
    ...rest,
    generatedUtc: "",
    sources: snapshot.sources.map((source) => ({ ...source, lastSuccessUtc: "" })),
  };
}

/** True when the two snapshots differ only in generatedUtc, checkedUtc and sources[].lastSuccessUtc. */
export function sameData(a: Snapshot, b: Snapshot): boolean {
  return canonicalJson(withoutRunTimes(a)) === canonicalJson(withoutRunTimes(b));
}

/**
 * checkedUtc = now ("2026-11-22T16:11:43Z": seconds, no milliseconds, like merge.ts).
 * generatedUtc = the previous one when nothing else changed, else the one `next` carries.
 */
export function stampSnapshot(next: Snapshot, previous: Snapshot | null, now: Date): Snapshot {
  const checkedUtc = `${now.toISOString().slice(0, 19)}Z`;
  const unchanged = previous !== null && sameData(next, previous);
  return {
    ...next,
    generatedUtc: unchanged ? previous.generatedUtc : next.generatedUtc,
    checkedUtc,
  };
}
