import { createFileRoute } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useState } from "react";
import { Calendar } from "../components/dashboard/Calendar.js";
import { Footer } from "../components/dashboard/Footer.js";
import { Leaders } from "../components/dashboard/Leaders.js";
import { LeagueTable } from "../components/dashboard/LeagueTable.js";
import { OtherLeagues } from "../components/dashboard/OtherLeagues.js";
import { HiddenLeaguesRail, InterestRail } from "../components/dashboard/Rail.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import type { InterestFilter } from "../lib/dashboard.js";
import { readHidden, saveHidden } from "../lib/hiddenCompetitions.js";
import { readInterestFilter, saveInterestFilter } from "../lib/interestFilter.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { readCompact, saveCompact } from "../lib/tableMode.js";
import { effectiveTiers, readTeamTiers } from "../lib/teamTiers.js";
import type { Snapshot } from "../model.js";

/** Home: the desktop dashboard (tables on top, a 7-day calendar below). */
export const Route = createFileRoute("/")({ component: Dashboard });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Dashboard() {
  const { t } = useLang();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // Fixed at load: the calendar and the freshness ages are measured from this moment.
  const [now] = useState(() => new Date());
  const [hiddenIds, setHiddenIds] = useState<string[]>(readHidden);
  // Competition id the calendar is filtered to; not remembered.
  const [filterId, setFilterId] = useState<string | null>(null);
  // Matches mode: short tables, no Leaders, more room for the calendar. Remembered.
  // Main/secondary teams chosen on /settings, if any; read once, on mount.
  const [storedTiers] = useState(readTeamTiers);
  const [compact, setCompact] = useState<boolean>(readCompact);

  // Which matches the calendar shows by team interest. Remembered.
  const [interestFilter, setInterestFilter] = useState<InterestFilter>(readInterestFilter);

  function chooseInterest(value: InterestFilter) {
    setInterestFilter(value);
    saveInterestFilter(value);
  }

  function toggleCompact() {
    const next = !compact;
    setCompact(next);
    saveCompact(next);
  }

  function hideCompetition(id: string) {
    const next = [...hiddenIds, id];
    setHiddenIds(next);
    saveHidden(next);
    if (filterId === id) setFilterId(null);
  }

  function restoreCompetition(id: string) {
    const next = hiddenIds.filter((hidden) => hidden !== id);
    setHiddenIds(next);
    saveHidden(next);
  }

  useEffect(() => {
    let cancelled = false;
    loadSnapshot().then(
      (snapshot) => {
        if (!cancelled) setState({ status: "ready", snapshot });
      },
      () => {
        if (!cancelled) setState({ status: "failed" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.status !== "ready") {
    return (
      <div className="app app-message">
        <Header />
        <main className="message">
          {state.status === "loading" ? (
            <p>{t.loading}</p>
          ) : (
            <>
              <p>{t.loadFailed}</p>
              <p className="hint">{t.loadFailedHint}</p>
            </>
          )}
        </main>
      </div>
    );
  }

  const snapshot = state.snapshot;
  const tiers = effectiveTiers(storedTiers, snapshot);
  const teams = new Map(snapshot.teams.map((team) => [team.id, team]));
  const tierA = snapshot.competitions.filter((c) => c.tier === "A");
  const visible = tierA.filter((c) => !hiddenIds.includes(c.id));
  // A CSS variable rather than gridTemplateColumns itself, so the narrow-screen media
  // queries in index.css can still override the column count.
  const leaguesStyle = { "--cols": Math.max(1, visible.length) } as CSSProperties;
  const hidden = tierA.filter((c) => hiddenIds.includes(c.id));

  return (
    <div className="app dash">
      <Header generatedUtc={snapshot.generatedUtc} />
      <HiddenLeaguesRail hiddenCompetitions={hidden} onRestore={restoreCompetition} />
      <main className="leagues" style={leaguesStyle}>
        {visible.map((competition) => (
          <section
            className={competition.flag === "eu" ? "lg eu" : "lg"}
            key={competition.id}
            aria-label={competition.name}
          >
            <LeagueTable
              competition={competition}
              rows={snapshot.standings.filter((s) => s.competitionId === competition.id)}
              teams={teams}
              filtered={filterId === competition.id}
              compact={compact}
              onToggleFilter={() =>
                setFilterId(filterId === competition.id ? null : competition.id)
              }
              onHide={() => hideCompetition(competition.id)}
            />
            {compact ? null : (
              <Leaders
                leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
                teams={teams}
              />
            )}
          </section>
        ))}
      </main>
      <button type="button" className="split" onClick={toggleCompact}>
        <span className="split-label">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={compact ? "M6 9l6 6 6-6" : "M6 15l6-6 6 6"} />
          </svg>
          {compact ? t.fullTables : t.moreRoomForMatches}
        </span>
      </button>
      <InterestRail value={interestFilter} onChange={chooseInterest} />
      <div className="lower">
        <Calendar
          matches={snapshot.matches}
          competitions={snapshot.competitions}
          teams={snapshot.teams}
          favourites={tiers.main}
          follow={tiers.secondary}
          now={now}
          competitionFilter={filterId}
          interestFilter={interestFilter}
        />
        <OtherLeagues />
      </div>
      <Footer sources={snapshot.sources} generatedUtc={snapshot.generatedUtc} now={now} />
    </div>
  );
}
