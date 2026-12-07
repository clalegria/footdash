import { useLayoutEffect, useRef, useState } from "react";
import { competitionDays } from "../../lib/competitionDays.js";
import { withClockStatus } from "../../lib/dashboard.js";
import { startIndexFor } from "../../lib/phonePager.js";
import { formatKickoffTime, madeiraDayKey } from "../../lib/time.js";
import type { Match } from "../../model.js";
import { useLang } from "../LangProvider.js";
import { DayColumn, type Lookups } from "./Calendar.js";
import { BallIcon } from "./Rail.js";

type Props = {
  /** Every match of the competition in the snapshot. */
  matches: Match[];
  lookups: Lookups;
  now: Date;
  /** The dashboard's goals toggle when the popup opened; the popup keeps its own copy. */
  goalsOpen: boolean;
};

/** A competition's matches by day, with the calendar's own lines and goals button. */
export function MatchesTab({ matches, lookups, now, goalsOpen: initialGoalsOpen }: Props) {
  const { t } = useLang();
  const [goalsOpen, setGoalsOpen] = useState(initialGoalsOpen);
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
  const days = competitionDays(
    matches.map((m) => withClockStatus(m, now)),
    now,
  );
  const nowTime = formatKickoffTime(now.toISOString());
  const start = startIndexFor(
    days.map((day) => day.key),
    madeiraDayKey(now),
  );
  const listRef = useRef<HTMLDivElement>(null);

  // Opens with today (or the next day with matches) at the top.
  useLayoutEffect(() => {
    const target = listRef.current?.children[start];
    if (target instanceof HTMLElement) {
      target.scrollIntoView({ block: "start" });
    }
  }, [start]);

  function flip(matchId: string) {
    const next = new Set(flipped);
    if (next.has(matchId)) {
      next.delete(matchId);
    } else {
      next.add(matchId);
    }
    setFlipped(next);
  }

  const label = goalsOpen ? t.goalsHideAll : t.goalsShowAll;
  return (
    <>
      <div className="dlg-tools">
        <button
          type="button"
          className="lg-btn"
          aria-pressed={goalsOpen}
          aria-label={label}
          title={label}
          onClick={() => {
            setGoalsOpen(!goalsOpen);
            setFlipped(new Set());
          }}
        >
          <BallIcon />
        </button>
      </div>
      <div className="dlg-days" ref={listRef}>
        {days.map((bucket) => (
          <DayColumn
            key={bucket.key}
            bucket={bucket}
            nowTime={nowTime}
            now={now}
            lookups={lookups}
            goalsOpen={goalsOpen}
            flippedGoals={flipped}
            onFlipGoals={flip}
          />
        ))}
      </div>
    </>
  );
}
