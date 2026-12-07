import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { type ReactNode, useState } from "react";
import { competitionName } from "../../lib/competitionName.js";
import { type HostedCup, nearestCupId } from "../../lib/cups.js";
import { hasPhases } from "../../lib/phases.js";
import { MAX_MAIN } from "../../lib/tablesView.js";
import type { Competition, Phase, StandingRow, Team } from "../../model.js";
import { Flag } from "../Flag.js";
import { useLang } from "../LangProvider.js";
import { ExpandDialog, type ExpandExtra } from "./ExpandDialog.js";
import { LeftIcon, RightIcon } from "./icons.js";
import { PhaseBrowser } from "./PhaseBrowser.js";

type Props = {
  competition: Competition;
  rows: StandingRow[];
  /** This competition's phases in order; empty for a league. */
  phases: Phase[];
  teams: Map<string, Team>;
  /** The domestic cups this card can switch to; empty or absent on a cup-less league. */
  cups?: HostedCup[];
  /** The competition id the calendar is filtered to, if any. */
  filterId: string | null;
  /** Matches mode: only the top rows, so the table needs no scrolling. */
  compact: boolean;
  /** Filter the calendar to this competition, or to the cup shown (the same id again clears). */
  onToggleFilter: (competitionId: string) => void;
  /** The team chosen for the calendar, if any; its row is highlighted. */
  selectedTeamId: string | null;
  /** A team row was clicked (the same team again clears the choice). */
  onSelectTeam: (teamId: string) => void;
  /** Which view the move button sends the competition to; absent means no button. */
  moveTo?: "main" | "secondary" | undefined;
  onMove?: () => void;
  /** The move button is off: main is full (moving up) or would be left empty (moving down). */
  moveDisabled?: boolean;
  /** Replaces the usual reason shown under a disabled move item. */
  moveReason?: string | undefined;
  /** Swap with the neighbour on the left; absent at the left end, where the button is disabled. */
  onMoveLeft?: (() => void) | undefined;
  /** Swap with the neighbour on the right; absent at the right end, where the button is disabled. */
  onMoveRight?: (() => void) | undefined;
  /** Shown under the league's table and hidden while a cup is shown: the league's scorers and assists. */
  footer?: ReactNode;
  /** What the league's expand popup shows besides its table (players, matches). */
  expand?: ExpandExtra | undefined;
};

/** A funnel: filter the calendar. */
function FilterIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinejoin="round" d="M3 4.5h18l-7 8.5v6l-4 1.5V13Z" />
    </svg>
  );
}

/** Four corner arrows pointing outward: open the full table. */
function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 9V4h5M4 4l6 6M20 9V4h-5M20 4l-6 6M4 15v5h5M4 20l6-6M20 15v5h-5M20 20l-6-6"
      />
    </svg>
  );
}

/** A trophy: the domestic cups. */
function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 4h10v5a5 5 0 0 1-10 0ZM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v4M8 20h8"
      />
    </svg>
  );
}

/** Three dots in a row: the options menu. */
function DotsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <circle cx="5" cy="12" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="19" cy="12" r="1.5" />
    </svg>
  );
}

/** An arrow pointing down: move to the secondary view. */
function DownIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M6 13l6 6 6-6" />
    </svg>
  );
}

/** An arrow pointing up: move to the main view. */
function UpIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 19V5M6 11l6-6 6 6" />
    </svg>
  );
}

/** One competition's header and full table: #, team, played, points, form. */
export function LeagueTable({
  competition,
  rows,
  phases,
  teams,
  cups = [],
  filterId,
  compact,
  onToggleFilter,
  selectedTeamId,
  onSelectTeam,
  moveTo,
  onMove,
  moveDisabled = false,
  moveReason: moveReasonOverride,
  onMoveLeft,
  onMoveRight,
  footer,
  expand,
}: Props) {
  const { lang, t } = useLang();
  const moveLabel = moveTo === "secondary" ? t.moveToSecondary : t.moveToMain;
  // Why the move item is off, shown under its label.
  const moveReason = moveReasonOverride ?? (moveTo === "main" ? t.mainFull(MAX_MAIN) : t.mainLast);
  // The cups button shows only on a league that hosts cups (config `cups:`), so the
  // Championship has none: English cups live in the Premier League card.
  const showCups = cups.length > 0;
  // Cups view: the card shows one of the league's cups instead of its table. Not remembered.
  const [cupsView, setCupsView] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [cupId, setCupId] = useState<string | null>(null);
  const cup = cupsView ? (cups.find((c) => c.competition.id === cupId) ?? cups[0]) : undefined;
  const shown = cup === undefined ? competition : cup.competition;
  // The expand button: a league with a table or phases, or the cup shown if it has phases.
  const canExpand =
    cup === undefined ? rows.length > 0 || hasPhases(phases) : hasPhases(cup.phases);
  const cupsLabel = cupsView ? t.showTable : t.cups;

  function toggleCups() {
    if (cupsView) {
      setCupsView(false);
      return;
    }
    // Open on the cup with the match nearest to now.
    setCupId(nearestCupId(cups, new Date()) ?? null);
    setCupsView(true);
  }

  return (
    <>
      <div className="lg-head">
        <h2 title={competitionName(competition, lang)}>
          {competition.flag === undefined ? null : (
            <span className="flag-box">
              <Flag code={competition.flag} title={competitionName(competition, lang)} />
              {competition.flagMark === undefined ? null : (
                <span className="flag-mark">{competition.flagMark}</span>
              )}
            </span>
          )}
          {competitionName(competition, lang)}
        </h2>
        {showCups ? (
          <button
            type="button"
            className="lg-btn"
            aria-label={cupsLabel}
            title={cupsLabel}
            aria-pressed={cupsView}
            onClick={toggleCups}
          >
            <TrophyIcon />
          </button>
        ) : null}
        {canExpand ? (
          <button
            type="button"
            className="lg-btn"
            aria-label={t.expand}
            title={t.expand}
            onClick={() => setExpanded(true)}
          >
            <ExpandIcon />
          </button>
        ) : null}
        <button
          type="button"
          className="lg-btn"
          aria-pressed={filterId === shown.id}
          aria-label={
            filterId === shown.id
              ? t.filterActive(competitionName(shown, lang))
              : t.filterLeague(competitionName(shown, lang))
          }
          title={
            filterId === shown.id
              ? t.filterActive(competitionName(shown, lang))
              : t.filterLeague(competitionName(shown, lang))
          }
          onClick={() => onToggleFilter(shown.id)}
        >
          <FilterIcon />
        </button>
        {moveTo === undefined ? null : (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="lg-btn"
                aria-label={t.moreOptions}
                title={t.moreOptions}
              >
                <DotsIcon />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="menu" align="end" sideOffset={4}>
                <DropdownMenu.Item
                  className="menu-item"
                  disabled={onMoveLeft === undefined}
                  onSelect={onMoveLeft}
                >
                  <LeftIcon />
                  {t.moveLeft}
                </DropdownMenu.Item>
                <DropdownMenu.Item
                  className="menu-item"
                  disabled={onMoveRight === undefined}
                  onSelect={onMoveRight}
                >
                  <RightIcon />
                  {t.moveRight}
                </DropdownMenu.Item>
                <DropdownMenu.Item className="menu-item" disabled={moveDisabled} onSelect={onMove}>
                  {moveTo === "secondary" ? <DownIcon /> : <UpIcon />}
                  <span>
                    {moveLabel}
                    {moveDisabled ? <span className="menu-item-reason">{moveReason}</span> : null}
                  </span>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
      {cup === undefined ? (
        <PhaseBrowser
          competition={competition}
          rows={rows}
          phases={phases}
          teams={teams}
          compact={compact}
          selectedTeamId={selectedTeamId}
          onSelectTeam={onSelectTeam}
        />
      ) : (
        <>
          <div className="cup-bar">
            <select
              className="cup-select"
              aria-label={t.pickCup}
              title={t.pickCup}
              value={cup.competition.id}
              onChange={(event) => setCupId(event.target.value)}
            >
              {cups.map((c) => (
                <option key={c.competition.id} value={c.competition.id}>
                  {competitionName(c.competition, lang)}
                </option>
              ))}
            </select>
          </div>
          {hasPhases(cup.phases) ? (
            <PhaseBrowser
              key={cup.competition.id}
              competition={cup.competition}
              rows={cup.rows}
              phases={cup.phases}
              teams={teams}
              compact={compact}
              selectedTeamId={selectedTeamId}
              onSelectTeam={onSelectTeam}
            />
          ) : (
            <p className="cup-empty">{t.noCupMatches}</p>
          )}
        </>
      )}
      {cup === undefined ? footer : null}
      <ExpandDialog
        open={expanded}
        onOpenChange={setExpanded}
        competition={shown}
        rows={cup === undefined ? rows : cup.rows}
        phases={cup === undefined ? phases : cup.phases}
        teams={teams}
        extra={cup === undefined ? expand : undefined}
      />
    </>
  );
}
