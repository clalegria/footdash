# National teams
The national teams view: Tier N competitions in `config/competitions.yaml`, national team
interest in `config/teams.yaml`, flags in `config/national-teams.yaml`.

## Phase 1 (built 2026-12-07, not live yet)
- DECIDED (2026-12-07): an **active** national competition (a match within
  `active_window_days`), or one **in progress** (its edition has a match still scheduled;
  fetched through the end of its next phase), is a full column, as in the main view. An inactive one is a
  **one-line row**: flag, name, and the next match's month ("Próximo jogo: Mar 2027") when
  one is scheduled, else the last edition's winner ("Vencedor: Espanha (2024)"), else its
  season. The rows stack in one column, or in several when they do not fit; a row opens
  the expand popup (phases, players, matches) of what ESPN reports: the last edition, or
  the next one once ESPN has its draw.
- DECIDED: ingest the seven Tier N competitions already in config. An inactive one is
  refetched at most every `national_refetch_days` (7) and never backfills assists (ESPN's
  `/statistics` instead), to keep ESPN calls down; an active one is fetched like a league.
- DECIDED: main and secondary national teams are their own lists (`national_favourites`,
  `national_follow`), with their own section in Settings → Teams; they shade the calendar
  and highlight rows like clubs.
- DECIDED: a national team's flag comes from its FIFA code (ESPN's abbreviation) through
  `config/national-teams.yaml`; its PT name is the country name the flags already use
  (`Polónia`). Unknown codes are logged and show the English name, no flag.
- DECIDED: national competitions stay in the national view; they cannot be moved.

## Phase 2
- DECIDED (2026-12-06): **friendlies** (ESPN `fifa.friendly`, verify) get no card; only
  friendlies with a main or secondary national team are ingested, into the calendar.
- DECIDED (2026-12-07): the other confederations' World Cup qualifiers, the U20 and U17
  World Cups, the U21 and U19 Euros, the Olympics, the Asian Cup and the Gold Cup are Tier N
  too (ESPN slugs checked that day). ESPN has no U17 Euro. A qualifier round where a team
  meets two or more opponents is a group round, shown as a table (`groupRoundsAsTables`).
- DECIDED (2026-12-07): confederation flags `world`, `caf`, `afc`, `concacaf`, `ofc` and
  `olympics`; youth editions add a corner mark ("20"). Inactive rows are two lines (name,
  then status), and a long name wraps rather than being cut.
- DECIDED (2026-12-07): the youth tournaments, the Olympics and the other confederations'
  cups and qualifiers count as secondary in the calendar (config `calendar: secondary`): their
  matches show only when a chosen team plays, their round is main or secondary, or the
  calendar is filtered to them. The World Cup, the Euros, the Nations League, the Copa América
  and the UEFA qualifiers show always.
- DECIDED (2026-12-07): national competitions' rounds, the group stage included, are set in
  Settings → Cup rounds like the cups' (their own "National teams" group, last), with the
  defaults in config `rounds:` (`group-stage` is every table phase of the competition).
- DECIDED (2026-12-07): Portugal's age-group sides (U23, U21, U20, U19, U17) are secondary
  national teams by default (`national_follow`); other youth sides are picked one by one. A
  youth side's name keeps its age only in Settings ("Portugal Sub-21").
- DECIDED (2026-12-07): the national view shows senior competitions first (active as columns,
  then inactive as lines), then the age-group ones (config `age_group`) the same way, in config
  order, which cannot be changed. The World Cup intercontinental play-offs (ESPN
  `fifa.wcq.ply`) are Tier N; a line names both winners of a two-path final.
