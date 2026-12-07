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
- PROPOSED: World Cup qualifiers of the other confederations (CONMEBOL, CONCACAF, CAF,
  AFC, OFC), the U20 World Cup and the U21 Euro, as more Tier N competitions; ESPN slugs to
  be confirmed by `pnpm probe` first.
- OPEN: flags for the nations still without a drawing (Africa, Asia, CONCACAF).
