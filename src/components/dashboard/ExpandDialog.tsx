import * as Dialog from "@radix-ui/react-dialog";
import * as Tabs from "@radix-ui/react-tabs";
import type {
  Competition,
  CompetitionLeaders,
  Match,
  Phase,
  StandingRow,
  Team,
} from "../../model.js";
import { Flag } from "../Flag.js";
import { useLang } from "../LangProvider.js";
import type { Lookups } from "./Calendar.js";
import { MatchesTab } from "./MatchesTab.js";
import { PhaseBrowser } from "./PhaseBrowser.js";
import { PlayerLists } from "./PlayerLists.js";

/** What a league's popup shows besides its table: players and matches. A cup has none. */
export type ExpandExtra = {
  leaders: CompetitionLeaders | undefined;
  /** Every match of the competition in the snapshot. */
  matches: Match[];
  lookups: Lookups;
  now: Date;
  goalsOpen: boolean;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  competition: Competition;
  rows: StandingRow[];
  phases: Phase[];
  teams: Map<string, Team>;
  extra?: ExpandExtra | undefined;
};

/**
 * A big popup: the competition's table (or a cup's phases) and, for a league, tabs for its
 * players and matches. Read-only: unlike the cards, its team rows are not buttons.
 */
export function ExpandDialog({
  open,
  onOpenChange,
  competition,
  rows,
  phases,
  teams,
  extra,
}: Props) {
  const { t } = useLang();
  const table = (
    <PhaseBrowser
      key={competition.id}
      competition={competition}
      rows={rows}
      phases={phases}
      teams={teams}
      compact={false}
      full
    />
  );
  const hasPlayers =
    extra !== undefined &&
    ((extra.leaders?.goals.length ?? 0) > 0 || (extra.leaders?.assists.length ?? 0) > 0);
  const hasMatches = extra !== undefined && extra.matches.length > 0;

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="dlg-overlay" />
        <Dialog.Content className="dlg" aria-describedby={undefined}>
          <div className="dlg-head">
            <Dialog.Title className="dlg-title">
              {competition.flag === undefined ? null : (
                <Flag code={competition.flag} title={competition.name} />
              )}
              {competition.name}
            </Dialog.Title>
            <Dialog.Close className="lg-btn" aria-label={t.closeDialog} title={t.closeDialog}>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </Dialog.Close>
          </div>
          {extra === undefined || (!hasPlayers && !hasMatches) ? (
            <div className="dlg-body">{table}</div>
          ) : (
            <Tabs.Root className="dlg-tabs" defaultValue="table">
              <Tabs.List className="dlg-tablist">
                <Tabs.Trigger className="dlg-tab" value="table">
                  {t.tabTable}
                </Tabs.Trigger>
                {hasPlayers ? (
                  <Tabs.Trigger className="dlg-tab" value="players">
                    {t.tabPlayers}
                  </Tabs.Trigger>
                ) : null}
                {hasMatches ? (
                  <Tabs.Trigger className="dlg-tab" value="matches">
                    {t.tabMatches}
                  </Tabs.Trigger>
                ) : null}
              </Tabs.List>
              <Tabs.Content className="dlg-body" value="table">
                {table}
              </Tabs.Content>
              {hasPlayers ? (
                <Tabs.Content className="dlg-body" value="players">
                  <PlayerLists leaders={extra.leaders} teams={teams} />
                </Tabs.Content>
              ) : null}
              {hasMatches ? (
                <Tabs.Content className="dlg-body" value="matches">
                  <MatchesTab
                    matches={extra.matches}
                    lookups={extra.lookups}
                    now={extra.now}
                    goalsOpen={extra.goalsOpen}
                  />
                </Tabs.Content>
              ) : null}
            </Tabs.Root>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
