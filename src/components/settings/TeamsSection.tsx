import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useMemo, useState } from "react";
import { competitionName } from "../../lib/competitionName.js";
import { settingsTeams } from "../../lib/teamNames.js";
import {
  clearTeamTiers,
  effectiveTiers,
  groupTeams,
  isCustomised,
  pickedTeams,
  readTeamTiers,
  saveTeamTiers,
  searchTeams,
  setTier,
  type TeamGroup,
  type TeamTiers,
  type Tier,
  tierOf,
} from "../../lib/teamTiers.js";
import type { Competition, Snapshot, Team } from "../../model.js";
import { Flag, hasFlag } from "../Flag.js";
import { useLang } from "../LangProvider.js";

/** How many matches the "Add a team" search shows. */
const SEARCH_LIMIT = 8;

/** The team's crest, or an empty box of the same size when it has none. */
function Crest({ team }: { team: Team }) {
  return team.crestUrl === undefined ? (
    <span className="crest-gap" />
  ) : (
    <img className="crest" src={team.crestUrl} alt="" width="18" height="18" />
  );
}

/** A league's flag, or nothing when it has none. */
function LeagueFlag({ competition }: { competition: Competition | undefined }) {
  const { lang } = useLang();
  if (competition === undefined || !hasFlag(competition.flag)) {
    return null;
  }
  return <Flag code={competition.flag} title={competitionName(competition, lang)} />;
}

/** A club's country after its name: the flag and a muted country name; nothing without a country. */
function TeamCountry({ team }: { team: Team }) {
  const { t } = useLang();
  if (team.country === undefined) {
    return null;
  }
  const name = t.countryName[team.country];
  return (
    <>
      {hasFlag(team.country) ? <Flag code={team.country} title={name ?? team.country} /> : null}
      {name === undefined ? null : <span className="team-country">{name}</span>}
    </>
  );
}

/** The main / secondary / none buttons for a team; `label` names what it picks for. */
function TierPicker({
  label,
  tier,
  onChoose,
}: {
  label: string;
  tier: Tier;
  onChoose: (tier: Tier) => void;
}) {
  const { t } = useLang();
  const options: Array<{ value: Tier; label: string; text: string }> = [
    { value: "main", label: t.tierMain, text: t.tierMain },
    { value: "secondary", label: t.tierSecondary, text: t.tierSecondary },
    { value: "none", label: t.tierNone, text: "—" },
  ];
  return (
    <fieldset className="interest" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === "none" ? "interest-btn tier-none" : "interest-btn"}
          aria-label={option.label}
          title={option.label}
          aria-pressed={tier === option.value}
          onClick={() => onChoose(option.value)}
        >
          {option.text}
        </button>
      ))}
    </fieldset>
  );
}

/** One team in the browse list: crest, name and the three-button picker. */
function TeamRow({
  team,
  tier,
  showCountry,
  onChoose,
}: {
  team: Team;
  tier: Tier;
  /** True in the "other" group, where the country says what league the club plays in. */
  showCountry: boolean;
  onChoose: (tier: Tier) => void;
}) {
  const { t } = useLang();
  return (
    <li className="team-row">
      <span className="team-name">
        <Crest team={team} />
        {team.name}
        {showCountry ? <TeamCountry team={team} /> : null}
      </span>
      <TierPicker label={t.tierGroup(team.name)} tier={tier} onChoose={onChoose} />
    </li>
  );
}

/** A picked team as a chip; clicking opens a menu to move it to the other tier or remove it. */
function PickedChip({
  team,
  tier,
  onChoose,
}: {
  team: Team;
  tier: "main" | "secondary";
  onChoose: (tier: Tier) => void;
}) {
  const { t } = useLang();
  const tierText = tier === "main" ? t.tierMain : t.tierSecondary;
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={`picked-chip ${tier}`}
          aria-label={t.teamChip(team.name, tierText)}
        >
          <Crest team={team} />
          {team.name}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className="menu" align="start" sideOffset={4}>
          <DropdownMenu.Item
            className="menu-item"
            onSelect={() => onChoose(tier === "main" ? "secondary" : "main")}
          >
            {tier === "main" ? t.teamMoveToSecondary : t.teamMoveToMain}
          </DropdownMenu.Item>
          <DropdownMenu.Item className="menu-item" onSelect={() => onChoose("none")}>
            {t.teamRemove}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** A "Main" or "Secondary" row of chips, or a muted "none yet" line. */
function ChipRow({
  title,
  tier,
  teams,
  onChoose,
}: {
  title: string;
  tier: "main" | "secondary";
  teams: Team[];
  onChoose: (teamId: string, tier: Tier) => void;
}) {
  const { t } = useLang();
  return (
    <div className="picked-row">
      <span className="picked-title">{title}</span>
      {teams.length === 0 ? (
        <span className="picked-empty">{t.noneYet}</span>
      ) : (
        <span className="picked-chips">
          {teams.map((team) => (
            <PickedChip
              key={team.id}
              team={team}
              tier={tier}
              onChoose={(next) => onChoose(team.id, next)}
            />
          ))}
        </span>
      )}
    </div>
  );
}

/** The clubs block or the national teams block: a heading and its two rows of chips. */
function PickedBlock({
  title,
  teams,
  tiers,
  onChoose,
}: {
  title: string;
  /** Only the teams of this block (clubs or national teams). */
  teams: Team[];
  tiers: TeamTiers;
  onChoose: (teamId: string, tier: Tier) => void;
}) {
  const { t } = useLang();
  return (
    <div className="picked-block">
      <h3>{title}</h3>
      <ChipRow
        title={t.pickedMainRow}
        tier="main"
        teams={pickedTeams(teams, tiers.main)}
        onChoose={onChoose}
      />
      <ChipRow
        title={t.pickedSecondaryRow}
        tier="secondary"
        teams={pickedTeams(teams, tiers.secondary)}
        onChoose={onChoose}
      />
    </div>
  );
}

/** The "Add a team" search and its (at most 8) matches, each with Main and Secondary buttons. */
function AddTeam({
  groups,
  tiers,
  onChoose,
}: {
  groups: TeamGroup[];
  tiers: TeamTiers;
  onChoose: (teamId: string, tier: Tier) => void;
}) {
  const { t } = useLang();
  const [search, setSearch] = useState("");
  const matches = searchTeams(groups, search, SEARCH_LIMIT);
  return (
    <div className="add-team">
      <h3>{t.addTeam}</h3>
      <input
        type="search"
        className="team-search"
        placeholder={t.addTeam}
        aria-label={t.addTeam}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {search.trim() !== "" && matches.length === 0 ? (
        <p className="hint">{t.noTeamsFound}</p>
      ) : null}
      {matches.length > 0 ? (
        <ul className="add-matches">
          {matches.map(({ team, competition }) => {
            const tier = tierOf(tiers, team.id);
            return (
              <li className="team-row" key={team.id}>
                <span className="team-name">
                  <Crest team={team} />
                  {team.name}
                  <LeagueFlag competition={competition} />
                  {competition === undefined && team.national !== true ? (
                    <TeamCountry team={team} />
                  ) : null}
                </span>
                <fieldset className="interest" aria-label={t.tierGroup(team.name)}>
                  <button
                    type="button"
                    className="interest-btn"
                    aria-pressed={tier === "main"}
                    onClick={() => onChoose(team.id, tier === "main" ? "none" : "main")}
                  >
                    {t.tierMain}
                  </button>
                  <button
                    type="button"
                    className="interest-btn"
                    aria-pressed={tier === "secondary"}
                    onClick={() => onChoose(team.id, tier === "secondary" ? "none" : "secondary")}
                  >
                    {t.tierSecondary}
                  </button>
                </fieldset>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** One folded league (or "other" / national teams) with its teams and how many are picked. */
function BrowseGroup({
  group,
  tiers,
  onChoose,
}: {
  group: TeamGroup;
  tiers: TeamTiers;
  onChoose: (teamId: string, tier: Tier) => void;
}) {
  const { lang, t } = useLang();
  const mainCount = group.teams.filter((team) => tierOf(tiers, team.id) === "main").length;
  const secondaryCount = group.teams.filter(
    (team) => tierOf(tiers, team.id) === "secondary",
  ).length;
  const counts = [
    mainCount > 0 ? t.mainCount(mainCount) : null,
    secondaryCount > 0 ? t.secondaryCount(secondaryCount) : null,
  ].filter((text) => text !== null);
  // The rows are built only while the league is open: all of them closed are ~1,600 rows.
  const [open, setOpen] = useState(false);
  return (
    <details className="team-group" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {group.youth === true ? (
          t.youthNationalTeams
        ) : group.national === true ? (
          t.nationalTeams
        ) : group.competition === undefined ? (
          t.otherTeams
        ) : (
          <>
            <LeagueFlag competition={group.competition} />
            {competitionName(group.competition, lang)}
          </>
        )}
        {counts.length > 0 ? <span className="group-counts">{counts.join(" · ")}</span> : null}
      </summary>
      {open ? (
        <ul>
          {group.teams.map((team) => (
            <TeamRow
              key={team.id}
              team={team}
              tier={tierOf(tiers, team.id)}
              showCountry={group.key === "other"}
              onChoose={(tier) => onChoose(team.id, tier)}
            />
          ))}
        </ul>
      ) : null}
    </details>
  );
}

/** The reset button, which first asks "Reset to defaults?" inline; the cup rounds tab uses it too. */
export function ResetButton({ onReset }: { onReset: () => void }) {
  const { t } = useLang();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="link-btn" onClick={() => setAsking(true)}>
        {t.resetDefaults}
      </button>
    );
  }
  return (
    <span className="reset-confirm">
      {t.confirmReset}
      <button
        type="button"
        className="link-btn"
        onClick={() => {
          setAsking(false);
          onReset();
        }}
      >
        {t.confirmResetYes}
      </button>
      <button type="button" className="link-btn" onClick={() => setAsking(false)}>
        {t.cancel}
      </button>
    </span>
  );
}

/** Settings > Teams: your picks first, a search to add teams, then every team by league. */
export function TeamsSection({ snapshot }: { snapshot: Snapshot }) {
  const { lang, t } = useLang();
  const [tiers, setTiers] = useState<TeamTiers>(() => effectiveTiers(readTeamTiers(), snapshot));

  function choose(teamId: string, tier: Tier) {
    const next = setTier(tiers, teamId, tier);
    setTiers(next);
    saveTeamTiers(next);
  }

  function reset() {
    clearTeamTiers();
    setTiers(effectiveTiers(null, snapshot));
  }

  // National teams are named for the language (Espanha, Espanha Sub-21), so search and sorting use that name.
  const teams = useMemo(() => settingsTeams(snapshot.teams, lang), [snapshot.teams, lang]);
  const groups = useMemo(
    () => groupTeams(teams, snapshot.competitions, snapshot.standings),
    [teams, snapshot.competitions, snapshot.standings],
  );
  const clubs = teams.filter((team) => team.national !== true);
  const nationals = teams.filter((team) => team.national === true);

  return (
    <section className="settings-section" aria-labelledby="teams-heading">
      <div className="section-head">
        <h2 id="teams-heading">{t.teamsSection}</h2>
        <span className="counts">
          {t.mainCount(tiers.main.length)} · {t.secondaryCount(tiers.secondary.length)}
        </span>
        {isCustomised(tiers, snapshot) ? <span className="customised">{t.customised}</span> : null}
        <span className="head-reset">
          <ResetButton onReset={reset} />
        </span>
      </div>
      <PickedBlock title={t.clubsHeading} teams={clubs} tiers={tiers} onChoose={choose} />
      <PickedBlock title={t.nationalTeams} teams={nationals} tiers={tiers} onChoose={choose} />
      <AddTeam groups={groups} tiers={tiers} onChoose={choose} />
      <h3 className="browse-heading">{t.browseByLeague}</h3>
      {groups.map((group) => (
        <BrowseGroup key={group.key} group={group} tiers={tiers} onChoose={choose} />
      ))}
    </section>
  );
}
