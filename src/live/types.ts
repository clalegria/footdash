/** The shapes of the live check; src/live/index.ts re-exports them. */
import type { Goal, LiveClock, MatchStatus, RedCard, Score } from "../model.js";

/** What ESPN said about one match, in the model's own fields. */
export type LiveUpdate = {
  status: MatchStatus;
  score?: Score;
  goals?: Goal[];
  goalDetail?: "scorers" | "full";
  redCards?: RedCard[];
  /** Only when status is "LIVE". */
  liveClock?: LiveClock;
};

/** One run of the live check, kept in localStorage so a reload can reuse it. */
export type LiveCheck = {
  /** When the requests were made. */
  checkedUtc: string;
  /** The snapshot's generatedUtc the check was made for. */
  snapshotUtc: string;
  /** By Match.id. */
  updates: Record<string, LiveUpdate>;
  /** True when every request failed. */
  failed: boolean;
};
