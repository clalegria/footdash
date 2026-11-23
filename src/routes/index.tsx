import { createFileRoute } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useState } from "react";
import { Calendar } from "../components/dashboard/Calendar.js";
import { Footer } from "../components/dashboard/Footer.js";
import { Leaders } from "../components/dashboard/Leaders.js";
import { LeagueTable } from "../components/dashboard/LeagueTable.js";
import { OtherLeagues } from "../components/dashboard/OtherLeagues.js";
import { Flag } from "../components/Flag.js";
import { useLang } from "../components/LangProvider.js";
import { LangToggle } from "../components/LangToggle.js";
import { ThemeToggle } from "../components/ThemeToggle.js";
import { readHidden, saveHidden } from "../lib/hiddenCompetitions.js";
import { loadSnapshot } from "../lib/snapshot.js";
import { readCompact, saveCompact } from "../lib/tableMode.js";
import { formatUpdated } from "../lib/time.js";
import type { Competition, Snapshot } from "../model.js";

/** Home: the desktop dashboard (tables on top, a 7-day calendar below). */
export const Route = createFileRoute("/")({ component: Dashboard });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

type HeaderProps = {
  /** Set once the snapshot is loaded. */
  generatedUtc?: string;
  hiddenCompetitions?: Competition[];
  onRestore?: (id: string) => void;
};

function Header({ generatedUtc, hiddenCompetitions = [], onRestore }: HeaderProps) {
  const { lang, t } = useLang();
  return (
    <header className="bar">
      <div className="brand">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <rect x="2.5" y="5" width="19" height="14" />
          <path d="M12 5v14" />
          <circle cx="12" cy="12" r="2.8" />
          <path d="M2.5 9.5h2.5v5H2.5M21.5 9.5H19v5h2.5" />
        </svg>
        footdash
      </div>
      {hiddenCompetitions.length === 0 ? null : (
        <fieldset className="restore" aria-label={t.hiddenLeagues}>
          {hiddenCompetitions.map((competition) => (
            <button
              type="button"
              className="lg-btn restore-btn"
              key={competition.id}
              aria-label={t.showLeague(competition.name)}
              title={t.showLeague(competition.name)}
              onClick={() => onRestore?.(competition.id)}
            >
              {competition.flag === undefined ? (
                competition.code
              ) : (
                <Flag code={competition.flag} title={competition.name} />
              )}
            </button>
          ))}
        </fieldset>
      )}
      {generatedUtc === undefined ? null : (
        <span className="updated">{t.updatedAt(formatUpdated(generatedUtc, lang))}</span>
      )}
      <div className="toggles">
        <LangToggle />
        <ThemeToggle />
      </div>
    </header>
  );
}

function Dashboard() {
  const { t } = useLang();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // Fixed at load: the calendar and the freshness ages are measured from this moment.
  const [now] = useState(() => new Date());
  const [hiddenIds, setHiddenIds] = useState<string[]>(readHidden);
  // Competition id the calendar is filtered to; not remembered.
  const [filterId, setFilterId] = useState<string | null>(null);
  // Matches mode: short tables, no Leaders, more room for the calendar. Remembered.
  const [compact, setCompact] = useState<boolean>(readCompact);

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
  const teams = new Map(snapshot.teams.map((team) => [team.id, team]));
  const tierA = snapshot.competitions.filter((c) => c.tier === "A");
  const visible = tierA.filter((c) => !hiddenIds.includes(c.id));
  // A CSS variable rather than gridTemplateColumns itself, so the narrow-screen media
  // queries in index.css can still override the column count.
  const leaguesStyle = { "--cols": Math.max(1, visible.length) } as CSSProperties;
  const hidden = tierA.filter((c) => hiddenIds.includes(c.id));

  return (
    <div className="app">
      <Header
        generatedUtc={snapshot.generatedUtc}
        hiddenCompetitions={hidden}
        onRestore={restoreCompetition}
      />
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
      <div className="lower">
        <Calendar
          matches={snapshot.matches}
          competitions={snapshot.competitions}
          teams={snapshot.teams}
          favourites={snapshot.favourites}
          follow={snapshot.follow}
          now={now}
          competitionFilter={filterId}
        />
        <OtherLeagues />
      </div>
      <Footer sources={snapshot.sources} generatedUtc={snapshot.generatedUtc} now={now} />
    </div>
  );
}
