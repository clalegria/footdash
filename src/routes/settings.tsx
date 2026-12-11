import { createFileRoute, Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
import { Flag, hasFlag } from "../components/Flag.js";
import { Footer } from "../components/Footer.js";
import { Header } from "../components/Header.js";
import { useLang } from "../components/LangProvider.js";
import { DisplaySection } from "../components/settings/DisplaySection.js";
import { ResetButton, TeamsSection } from "../components/settings/TeamsSection.js";
import { competitionName } from "../lib/competitionName.js";
import {
  clearRoundTiers,
  effectiveRoundTiers,
  groupOfferedCompetitions,
  offeredCompetitions,
  offeredRounds,
  type RoundTiers,
  readRoundTiers,
  roundTierOf,
  saveRoundTiers,
  setOnlyRoundTier,
  setRoundThreshold,
} from "../lib/roundTiers.js";
import { SETTINGS_TABS, type SettingsTab, settingsSearch } from "../lib/settingsTabs.js";
import { loadSnapshot } from "../lib/snapshot.js";
import type { Competition, Round, RoundId, RoundTier, Snapshot } from "../model.js";

/** `/settings?tab=teams`: the display (theme, zoom, columns, days, live), which teams and which cup rounds are main and secondary; Display when no tab is named. */
export const Route = createFileRoute("/settings")({
  validateSearch: settingsSearch,
  component: Settings,
});

/** The sidebar's icons: the SVG shapes of each tab (shield, monitor, trophy). */
const TAB_ICONS: Record<SettingsTab, ReactNode> = {
  teams: <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />,
  display: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  rounds: (
    <path d="M7 4h10v4a5 5 0 01-10 0zM7 6H4a3 3 0 003 4M17 6h3a3 3 0 01-3 4M12 13v4M8 20h8" />
  ),
};

type LoadState =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "ready"; snapshot: Snapshot };

function Settings() {
  const { t } = useLang();
  const { tab } = Route.useSearch();
  const current = tab ?? "display";
  const [state, setState] = useState<LoadState>({ status: "loading" });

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

  return (
    <div className="app settings-page">
      <Header />
      <main className="settings settings-wide">
        <div className="settings-top">
          <h1>{t.settings}</h1>
        </div>
        <nav className="about-tabs settings-tabs" aria-label={t.settingsTabsLabel}>
          {SETTINGS_TABS.map((one) => (
            <Link
              key={one}
              to="/settings"
              search={{ tab: one }}
              className="about-tab"
              aria-current={one === current ? "page" : undefined}
            >
              {t.settingsTabs[one]}
            </Link>
          ))}
        </nav>
        <div className="settings-shape">
          <nav className="settings-side" aria-label={t.settingsTabsLabel}>
            {SETTINGS_TABS.map((one) => (
              <Link
                key={one}
                to="/settings"
                search={{ tab: one }}
                className="side-link"
                aria-current={one === current ? "page" : undefined}
              >
                <svg
                  className="side-icon"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  {TAB_ICONS[one]}
                </svg>
                {t.settingsTabs[one]}
              </Link>
            ))}
          </nav>
          <div className="settings-content">
            {current === "display" ? <DisplaySection /> : null}
            {current !== "display" && state.status === "loading" ? <p>{t.loading}</p> : null}
            {current !== "display" && state.status === "failed" ? (
              <>
                <p>{t.loadFailed}</p>
                <p className="hint">{t.loadFailedHint}</p>
              </>
            ) : null}
            {current === "teams" && state.status === "ready" ? (
              <TeamsSection snapshot={state.snapshot} />
            ) : null}
            {current === "rounds" && state.status === "ready" ? (
              <RoundsSection snapshot={state.snapshot} />
            ) : null}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}

/** One select of a competition line: "off", then the offered rounds; the choice is a round id or null. */
function ThresholdSelect({
  label,
  competition,
  rounds,
  value,
  onChoose,
}: {
  label: string;
  competition: Competition;
  rounds: Round[];
  value: RoundId | undefined;
  onChoose: (roundId: RoundId | null) => void;
}) {
  const { lang, t } = useLang();
  // A threshold the competition does not offer reads as off.
  const shown = rounds.some((round) => round.id === value) ? value : undefined;
  return (
    <label className="round-pick">
      <span>{label}</span>
      <select
        className="round-select"
        aria-label={`${competitionName(competition, lang)}: ${label}`}
        value={shown ?? ""}
        onChange={(event) => onChoose(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">{t.roundOff}</option>
        {rounds.map((round) => (
          <option key={round.id} value={round.id}>
            {t.phaseName[round.name] ?? round.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One competition's line: its name, then two selects (secondary from, main from); one control when it has a single round. */
function CompetitionRounds({
  competition,
  snapshot,
  tiers,
  onThreshold,
  onOnly,
}: {
  competition: Competition;
  snapshot: Snapshot;
  tiers: RoundTiers;
  onThreshold: (
    competitionId: string,
    which: "secondaryFrom" | "mainFrom",
    roundId: RoundId | null,
  ) => void;
  onOnly: (competitionId: string, roundId: RoundId, tier: RoundTier | "none") => void;
}) {
  const { lang, t } = useLang();
  const rounds = offeredRounds(competition, snapshot.phases);
  const only = rounds.length === 1 ? rounds[0] : undefined;
  const thresholds = tiers[competition.id];
  const tierText: Record<RoundTier | "none", string> = {
    main: t.tierMain,
    secondary: t.tierSecondary,
    none: t.tierNone,
  };
  return (
    <li className="round-line">
      <span className="round-comp">{competitionName(competition, lang)}</span>
      {only !== undefined ? (
        <fieldset className="interest" aria-label={competitionName(competition, lang)}>
          {(["none", "secondary", "main"] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              className="interest-btn"
              aria-pressed={roundTierOf(tiers, competition, snapshot.phases, only.id) === tier}
              onClick={() => onOnly(competition.id, only.id, tier)}
            >
              {tierText[tier]}
            </button>
          ))}
        </fieldset>
      ) : (
        <span className="round-picks">
          <ThresholdSelect
            label={t.roundSecondaryFrom}
            competition={competition}
            rounds={rounds}
            value={thresholds?.secondaryFrom}
            onChoose={(roundId) => onThreshold(competition.id, "secondaryFrom", roundId)}
          />
          <ThresholdSelect
            label={t.roundMainFrom}
            competition={competition}
            rounds={rounds}
            value={thresholds?.mainFrom}
            onChoose={(roundId) => onThreshold(competition.id, "mainFrom", roundId)}
          />
        </span>
      )}
    </li>
  );
}

/** Per cup: which knockout rounds count as main or secondary matches whoever plays. */
function RoundsSection({ snapshot }: { snapshot: Snapshot }) {
  const { t } = useLang();
  const [tiers, setTiers] = useState<RoundTiers>(() =>
    effectiveRoundTiers(
      readRoundTiers(snapshot.competitions, snapshot.phases),
      snapshot.competitions,
    ),
  );

  function changeThreshold(
    competitionId: string,
    which: "secondaryFrom" | "mainFrom",
    roundId: RoundId | null,
  ) {
    const next = setRoundThreshold(tiers, competitionId, which, roundId);
    setTiers(next);
    saveRoundTiers(next);
  }

  function changeOnly(competitionId: string, roundId: RoundId, tier: RoundTier | "none") {
    const next = setOnlyRoundTier(tiers, competitionId, roundId, tier);
    setTiers(next);
    saveRoundTiers(next);
  }

  function reset() {
    clearRoundTiers();
    setTiers(effectiveRoundTiers(null, snapshot.competitions));
  }

  const competitions = offeredCompetitions(snapshot.competitions, snapshot.phases);
  if (competitions.length === 0) {
    return null;
  }
  const groups = groupOfferedCompetitions(competitions, snapshot.competitions);

  return (
    <section className="settings-section" aria-labelledby="rounds-heading">
      <div className="section-head">
        <h2 id="rounds-heading">{t.roundsSection}</h2>
        <span className="head-reset">
          <ResetButton onReset={reset} />
        </span>
      </div>
      <p className="hint">{t.roundsHint}</p>
      {groups.map((group) => {
        const flag = group.flag;
        const country = flag === undefined ? undefined : t.countryName[flag];
        return (
          <details className="team-group" key={group.key}>
            <summary>
              {group.kind === "uefa" ? t.groupUefa : null}
              {group.kind === "conmebol" ? t.groupConmebol : null}
              {group.kind === "other" ? t.groupOther : null}
              {group.kind === "national" ? t.groupNational : null}
              {group.kind === "host" ? (
                <>
                  {flag !== undefined && hasFlag(flag) ? (
                    <Flag code={flag} title={country ?? flag} />
                  ) : null}
                  {country ?? flag}
                </>
              ) : null}
            </summary>
            <ul>
              {group.competitions.map((competition) => (
                <CompetitionRounds
                  key={competition.id}
                  competition={competition}
                  snapshot={snapshot}
                  tiers={tiers}
                  onThreshold={changeThreshold}
                  onOnly={changeOnly}
                />
              ))}
            </ul>
          </details>
        );
      })}
    </section>
  );
}
