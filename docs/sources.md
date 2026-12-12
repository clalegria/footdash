# Data sources: findings and choices

Conclusions from `pnpm probe`; the raw coverage matrix it generates is
[probe/latest.md](probe/latest.md). Rerun the probe when a provider is added, a key
arrives, or a season turns over, then update this file.

**Status (2026-11-21):** ESPN and YouTube probed. football-data.org **not probed yet** (no
key). API-Football checked by hand 2026-12-02: the free plan has no current season.

**Decided (2026-11-22): ESPN is the primary source for every competition.** No fallback
provider (2026-12-06): a failed run keeps the last good snapshot. **Decided (2026-12-02):** TheSportsDB
for the Taça da Liga and Supertaça only; API-Football is not used.

## ESPN site API (unofficial, no key)

- **The original 27 slugs work** and report the current season where one is running
  (`2026-27 …`, Brasileirão and Libertadores `2026`). Of the five added 2026-11-23, bel.1,
  tur.1, gre.1 and aut.1 have 2026-27 standings; **sui.1 is stuck on 2025-26** (a real gap).
- **Fixtures**: scoreboard by **month** (`?dates=202611`). The documented day range
  (`?dates=20261114-20261128`) now returns HTTP 400, even for two days; single days
  work. A ±14-day window costs 2 calls per competition. A page holds 100 events unless
  `&limit=` says more (UECL qualifying had 150 in July 2026), so every call sends `limit=1000`.
- **UEFA qualifying** is its own league (`uefa.champions_qual`, `uefa.europa_qual`,
  `uefa.europa.conf_qual`; checked 2026-12-06): First/Second/Third/Playoff Round, July–August,
  same team ids; the main slugs have none of it. Merged in as the first phases (`espn_qualifying`).
- **Team colour**: the scoreboard's team has `color` / `alternateColor` (hex, no `#`);
  standings and leaders teams have neither (checked 2026-12-04). We use `color` only.
- **Standings**: leagues; the UCL/UEL/UECL league phase (36 rows); groups for
  Libertadores, Nations League and tournaments. Cups have none (expected).
- **Goals and assists**: `/statistics` returns **top-50 goals and top-50 assists**
  leaderboards. This is the real assists list football-data lacks.
  Empty for Coupe de France, Taça de Portugal and Euro qualifiers.
- **Goals of a match**: the scoreboard's `competitions[0].details[]` has every goal
  (`scoringPlay`, scorer, minute `45'+1'`, `ownGoal`, `penaltyKick`, no assists; shoot-out
  kicks have `shootout: true`). Assists are only in `/summary?event=<id>` (~450 KB)
  `keyEvents[]`: `participants[0]` scorer, `[1]` assist, no own-goal/penalty flags (read
  `type.text`). `team.id` is the side the goal **counts for**, so an own goal names the
  benefiting team. bel.1, tur.1, gre.1, aut.1 and sco.1 give no assists (`espn_assists: false`).
  One summary request per finished match, made once and reused from the previous snapshot
  (`goalDetail: "full"`). Both carry ESPN's athlete ids (scoreboard `athletesInvolved[].id`,
  summary `participants[].athlete.id`), kept as `scorerId` / `assistId` (`espn-<id>`).
- **Extra time and shoot-outs** (`status`, checked 2026-12-10): `STATUS_FINAL_AET` (period 4,
  clock "120'+2'") is extra time, no shoot-out; `STATUS_FINAL_PEN` is a shoot-out with period 5
  and clock "120'" after extra time, but "96'" when it followed the 90 minutes directly. So a
  shoot-out implies extra time only if the clock is 105' or later (`wentToExtraTime`).
- **`/statistics` lags**: on 2026-12-06 02:40 UTC por.1 still gave Pavlidis 13 after his
  hat-trick made it 16, while our own match goals were right. So the leaderboards are counted
  from the matches, in `data/goals/<competition>.json`: goals from the scoreboard for the whole
  season, assists from the summaries (window first, older matches 40 per competition and 150 per
  run in all). `/statistics` assists are only used until every stored match has its summary. Qualifying
  rounds are left out (phase named qualifying/preliminary, or config `qualifying_rounds`).
  The same `details[]` has the cards (`redCard`/`yellowCard`); a red with no
  `athletesInvolved` is a coach's, and is dropped. A second yellow is a `Red Card` plus an unnamed `Yellow Card` at the same minute;
  there is no second-yellow flag.
- **Team ids are shared across competitions**: FC Porto is `437` in Liga Portugal,
  Taça de Portugal and the Champions League, with the same display name. One id space
  for every competition removes most of the cross-provider mapping work.
- **Idle competitions** return their last edition (Euros 2024, Copa América 2024,
  AFCON 2025, World Cup 2026) with 0 fixtures in the window. "Active" must be decided
  from fixtures in the window, never from the season label.
- **Season**: `leagues[0].season.startDate` differs per league (por.1 1 Jul, esp.1 1 Jun);
  take the label from `season.displayName` ("2026-27 Spanish LALIGA"): `type.abbreviation`
  can read "League Phase". Event dates have no seconds (`2026-11-01T15:30Z`).
- **Status** is `status.type` {name, state pre/in/post, completed}. `STATUS_SUSPENDED` is
  `post` with `completed: false` and a fake 0-0. `score` is "0" before kick-off. No
  matchday on events. Cups have phases: `leagues[0].calendar[0].entries` (label,
  value, startDate, endDate) when `calendarType` is "list"; knockout events carry `leg`
  and `series` (`winner` once completed). Table phases: "Group", "League Phase".
- **Rounds** (probe 2026-11-29): every event has `season.slug`, its round ("4th-round",
  "first-round", "round-of-16", "round-of-32", "quarterfinals", "semifinals", "final",
  "knockout-round-playoffs", "league-phase"). Calendar labels name the same rounds ("4th Round",
  "Rd of 16", "Quarterfinals", "Knockout Round Playoffs", "Preliminary Round", "Qualifying
  Round", "First Stage"); `roundIdOf` (normalize.ts) turns label and slug into one id.
  **The Taça de Portugal's windows overlap** (Quarterfinals, Semifinals and Final all run
  to July), so a match goes to the phase of its slug; dates only place an event with no slug.
- **One-match supercups**: eng.charity, ger.super_cup and fra.super_cup have
  `calendarType` "day" and no calendar list (one "Final" phase holds every match); ita.super_cup
  has a single entry "2026 Italian Supercoppa". Their slug is the edition ("2026-italian-supercoppa"),
  read as the final.
- **Not on ESPN**: the Taça da Liga and the Supertaça Cândido de Oliveira are not among its
  220 leagues (`sports.core.api.espn.com/v2/sports/soccer/leagues`, checked 2026-11-29).
- **Tier B cups** (checked 2026-12-06): `ned.cup`, `ned.supercup`, `sco.tennents` (Scottish
  Cup), `sco.cis` (League Cup), `bra.copa_do_brazil` and `bra.supercopa_do_brazil` are on the
  current season, with scorers but **no assists** (0 of 41 goals in 12 summaries). No Belgian,
  Turkish, Greek or Austrian cup is on ESPN. TheSportsDB has the Belgian Cup (5831), Belgian
  Super Cup (5923), Greek Cup (5830) and ÖFB-Cup (5883), but its free key returns a season's
  *first* 15 matches, the early rounds; whether `eventsround.php` reaches the later rounds is
  untested (rate-limited). No free source found for the Turkish Cup.
- **Draw placeholders** (checked 2026-12-07): knockout matches before the draw have two
  placeholder teams with no logo, either inactive ("Group C Winner", Asian Cup) or active and
  named "TBD Home" / "TBD Away" (U21 Euro); both kinds are left out.
- **Standings stats**: `gamesPlayed wins ties losses pointsFor pointsAgainst
  pointDifferential points rank`. **Leaders**: the team is on `athlete.team` (no short name);
  50 per list; no nationality (athlete has only id, name, headshot, jersey; checked 2026-12-04).
- `broadcasts` are US-only (`[{market, names}]`, e.g. "USA Net"); used as the US channel.
  Another `region` returns none.
- **Live check from the browser** (`src/live/`; the one place a browser calls a provider):
  the scoreboard and `/summary` answer with `Access-Control-Allow-Origin: *`. A day's
  `?dates=YYYYMMDD` is the **New York day**, not UTC (checked 2026-12-06: Brasileirão 00:30Z
  kick-offs sit on the day before; aus.1/jpn.1 04:00Z is the previous day on 2026-11-07 but the
  same day on 2026-11-01, so it follows New York's daylight time). A match in play has
  `status.period`, `displayClock` ("67'", "45'+2'") and its goals and cards already in
  `details[]`. Seen live: `STATUS_HALFTIME` (clock stays "45'+2'"). **Not seen, guessed**
  (`PAUSES` in `src/live/parse.ts`): `STATUS_END_OF_REGULATION`, `STATUS_END_OF_EXTRATIME`
  (extra-time breaks), `STATUS_SHOOTOUT`; unknown names get no pause. Check them on the first
  live extra-time match.
- **Risk**: unofficial and undocumented; the range format already broke. Validate with
  zod and keep the last good snapshot on failure.

## football-data.org (needs `FOOTBALL_DATA_TOKEN`)

Free tier, permanent: 12 competitions (`CL PL ELC BL1 SA PD FL1 DED PPL BSA WC EC`),
10 requests/minute (keep ≥ 6.5 s between calls), delayed scores. REST v4, header
`X-Auth-Token`. `/scorers` is sorted by goals, so its `assists` is not an assists
leaderboard; `form` on standings may be null.

Not probed. The probe will check, per competition: current season, standings and
whether `form` is filled, fixtures in the window, top-15 scorers and whether
`assists` is filled, plus the longest range the cross-competition `/matches` accepts.

## API-Football (needs `API_FOOTBALL_KEY`)

Free plan: 100 requests/day, resets 00:00 UTC. Track `x-ratelimit-requests-remaining`
and hard-stop at 90 used.

**Checked by hand 2026-12-02: the free plan cannot read the current season.**
`/fixtures?league=97&season=2026` (and 550) returns HTTP 200 with
`errors.plan: "Free plans do not have access to this season, try from 2022 to 2024."` and no
`x-ratelimit-requests-remaining` header, so a plan refusal hides in a 200. The data is there
on a paid plan: `/leagues?country=Portugal` lists **Taça da Liga (97)** and **Super Cup
(550**, the Supertaça) with 2026 as the current season, plus Taça de Portugal (96) and
Primeira Liga (94). The free plan is no use for this dashboard; `pnpm probe` would only
confirm this.

## TheSportsDB (free key `123`, no account)
Checked 2026-12-02. Used for the Taça da Liga (league 4509) and Supertaça (5924):
`lookupleague.php?id=` gives `strCurrentSeason` ("2026-2027", or "2026" for the Supertaça),
then `eventsseason.php?id=&s=` the season's matches.
- **The free key has the current season.** `strTimestamp` is UTC (its Taça de Portugal
  kickoffs equal ESPN's).
- **At most 15 events per season** (Taça de Portugal: 15 of 136). Fine for 7 and 1 matches.
- **No rounds** (`intRound` "0"), so `round_sizes` in config deals matches into rounds by
  kickoff. No shoot-out score: status `PEN` with a level score.
- **No team ids shared with ESPN**: names ("Porto", "Famalicao") are matched to teams.yaml
  aliases or snapshot team names, exactly.
- **~30 requests a minute**; over it, Cloudflare answers `error code: 1015` (not JSON) for
  a few minutes.

## YouTube highlights (channel RSS, no key)

| Channel | Verdict |
|---|---|
| DAZN Portugal | **Best source.** `Resumo \| Aston Villa 0-0 Sunderland \| Premier League 26/27`, 9 of 15 entries. Covers PL and more. Titles have typos ("Ipwitch"), so aliases matter. |
| Serie A | Good: `… \| LAZIO-LECCE \| HIGHLIGHTS \| SERIE A ENILIVE 2026/27`, 10 of 15. Also Coppa Italia: `… \| INTER-GENOA \| HIGHLIGHTS \| Coppa Italia Frecciarossa 2026/27`. |
| LaLiga | Good format (`RAYO VALLECANO 0 - 1 VALENCIA CF \| RESUMEN LALIGA EA SPORTS`), but only 2 of 15: Shorts and press conferences crowd the feed. |
| Sport TV | Has `Resumo: FC Porto 1-1 Paredes (3-1 após G.P.) - Taça de Portugal`, but 1 of 15 among Shorts and interviews. |
| VSPORTS (Liga Portugal) | Posts per-match `Resumo: FC Porto 3-1 Benfica (Liga 26/27 #7)`, but 5+ flash interviews per match push it out of the feed: 0 of 15. |
| Bundesliga, UEFA | 1 of 15; mostly Shorts. |
| Premier League, Ligue 1 | 0 of 15. PL highlights come from DAZN Portugal instead. |
| SPFL | **Clean**: `Rangers 3-2 Aberdeen \| HIGHLIGHTS \| William Hill Premiership`, one per match plus a weekly round-up; plays in PT. |
| beIN SPORTS Türkiye | Süper Lig `Konyaspor - Beşiktaş - Highlights/Özet` right after full time, then a `MAÇ ÖZETİ`; ~13 uploads a day (other leagues, basketball, talk shows), so it needs the Data API. |
| AFC Ajax | Club channel: `… \| Highlights Ajax - ADO Den Haag \| VriendenLoterij Eredivisie`, also women's and Jong Ajax (skipped). |
| German Football | The DFB's English channel, **clean**: `Catchy line! | Bayer 04 Leverkusen vs RB Leipzig | Highlights | DFB-Pokal`, every Pokal match, ~4 h after full time, plays in PT (checked 2026-12-03). Also Germany national-team highlights. |
| FC Bayern München | Club channel, fallback for DFB-Pokal: `… FC Bayern vs. Hertha BSC 6-1 \| DFB-Pokal Highlights`. Bayern's matches only. |
| CONMEBOL Libertadores | **Clean**, PT-BR: `PALMEIRAS X ESTUDIANTES | MELHORES MOMENTOS | CONMEBOL LIBERTADORES 2026`, 1–3 h after full time (checked 2026-11-29, 100 uploads back to August). Same-pattern noise is filtered out: `GOL`/`GOLS` and `DISPUTA DE PÊNALTIS` clips naming both teams, and the women's `LIBERTADORES FEMININA`/`FEMENINA` with the same club names. Also round-up magazines, full old matches, and features. No region restriction listed; check playback in PT. |
| FIFA | **Clean** for the U17 World Cup: `France v Italy \| Semi-Final \| HIGHLIGHTS \| FIFA U-17 World Cup 2026`, ~3 h after full time (checked 2026-12-12). Busy: senior World Cup highlights with catchy titles, 60-second cuts, draws. |
| Brighton & Hove Albion | Club channel, **clean**: `HIGHLIGHTS \| Brighton v Monaco \| UEFA Conference League`, ~1 day after full time; also U21 matches and press conferences. |
| Atalanta | Club channel, not used: its European highlights carry no highlight word (`Nevicata di Goal 🌨️ \| Riga-Atalanta 1-6 \| UECL League Phase MD5`), only a catchy line, like its interviews. |
| Liga Portugal official | Magazines only; dropped from config. |

- **A feed holds only the latest 15 uploads**, which on a matchday can span ~7 h (DAZN
  Portugal, 2026-11-22). Ingest keeps what it saw in `data/highlights.json`.
- **Ingest reads the long-form uploads feed** (`?playlist_id=UULF` + the channel id
  without `UC`): same RSS, no Shorts. Checked 2026-11-23: LaLiga 11 of 15 highlights (2 on
  the channel feed), Bundesliga 14 (1), Serie A 13, DAZN 8.
- **Highlights playlists are per matchday** (LaLiga, Bundesliga, Ligue 1, VSPORTS), so a
  fixed playlist id in config would go stale every week.
- **Data API when `YOUTUBE_API_KEY` is set**: `playlistItems.list` on the UULF playlist,
  1 quota unit per call, 50 items per page, 10k units/day free, key sent as the
  `X-Goog-Api-Key` header. Use `contentDetails.videoPublishedAt` (the video's own date;
  `snippet.publishedAt` is when it joined the playlist); no `videoPublishedAt` means
  private or deleted. RSS stays the fallback.
- **Ligue 1's per-match titles have no "highlights" word** (`OGC NICE - PARIS
  SAINT-GERMAIN (2-3) | Week 11`), so only it has `plain_titles: true` in config; DAZN's carry goal clips (`Golo de …`) with both teams.
- **Geo-blocking is not checked** (the probe runs on this PC, not a phone in Portugal).
  Check a few links by hand on the phone.

## Not used
- **FotMob**: signed API behind Cloudflare, scraping is against its terms; `soccerdata`
  dropped its scraper.
- **Sportmonks free**: only Danish Superliga and Scottish Premiership.
- **TheSportsDB free**: capped results; acceptable for crests only.
- **FBref**: no API, lost its advanced stats in Jan 2026.
