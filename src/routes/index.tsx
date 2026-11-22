import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Calendar } from "../components/dashboard/Calendar.js";
import { Footer } from "../components/dashboard/Footer.js";
import { Leaders } from "../components/dashboard/Leaders.js";
import { LeagueTable } from "../components/dashboard/LeagueTable.js";
import { OtherLeagues } from "../components/dashboard/OtherLeagues.js";
import { useLang } from "../components/LangProvider.js";
import { LangToggle } from "../components/LangToggle.js";
import { ThemeToggle } from "../components/ThemeToggle.js";
import { loadSnapshot } from "../lib/snapshot.js";
import type { Snapshot } from "../model.js";

/** Home: the desktop dashboard (tables on top, a 7-day calendar below). */
export const Route = createFileRoute("/")({ component: Dashboard });

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Header() {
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
  const favourites = new Set(snapshot.favourites);
  const follow = new Set(snapshot.follow);
  const tierA = snapshot.competitions.filter((c) => c.tier === "A");

  return (
    <div className="app">
      <Header />
      <main className="leagues">
        {tierA.map((competition) => (
          <section className="lg" key={competition.id} aria-label={competition.name}>
            <LeagueTable
              competition={competition}
              rows={snapshot.standings.filter((s) => s.competitionId === competition.id)}
              teams={teams}
              favourites={favourites}
              follow={follow}
            />
            <Leaders
              leaders={snapshot.leaders.find((l) => l.competitionId === competition.id)}
              teams={teams}
            />
          </section>
        ))}
      </main>
      <div className="lower">
        <Calendar
          matches={snapshot.matches}
          competitions={snapshot.competitions}
          teams={snapshot.teams}
          favourites={snapshot.favourites}
          follow={snapshot.follow}
          now={now}
        />
        <OtherLeagues />
      </div>
      <Footer sources={snapshot.sources} generatedUtc={snapshot.generatedUtc} now={now} />
    </div>
  );
}
