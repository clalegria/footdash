# Feeds
A fourth view on the rail, after the national teams: four columns of links out (PT news, EN
news, podcasts, YouTube). Nothing is played or read inside footdash.

## Decided
- **Sources** are the owner's, in `config/feeds.yaml` (urls and channel ids `# verify`):
  PT news A Bola, Record, Zerozero, Maisfutebol (no O Jogo: no feed); EN news BBC Sport,
  Guardian, Sky Sports, The Independent, FourFourTwo, Football365 (UK only, by choice); podcasts Tifo Football Podcast, The Totally Football Show, The Athletic FC
  Tactics Podcast, On The Continent (all Acast RSS); YouTube Football Meta, Alfie Potts
  Harmer, Tifo Football, Adam Clery (ACFC), The Athletic FC, The Purist (`UULF` uploads).
- **YouTube comes from the Data API** (`playlistItems.list`, 50 videos), RSS as the fallback
  and without a key: YouTube's RSS answers 503 for hours most nights.
- **No r/soccer**: Reddit 403s scripts and sends the live site no CORS header (tested in
  the owner's browser, 2026-12-08).
- **`pnpm feeds`** (`scripts/feeds/`) reads every source into `public/data/feeds.json`
  (`FeedsSnapshot` in `src/model.ts`), on every hourly run, after the dashboard upload and
  allowed to fail: news never blocks football. `pull-data` also pulls it, a missing one
  is no error; `pnpm push-feeds` uploads it. A failed connection is tried 3 times. A failed
  source keeps its items, `stale`; the column says "Not updating" after 6 hours without it.
- **Football only**: config `not_football` words drop a news title in any source (A Bola has
  no sections); per-source `exclude_categories`/`exclude_title`/`exclude_url` drop sections,
  promos and Football365's betting previews.
- **Podcasts open the show in the Spotify app** (config `spotify_show`): `spotify:show:` on
  desktop, open.spotify.com on a phone. Not per episode: Spotify's API needs Premium since
  Feb 2026 and its pages expose only the newest episode.
- **YouTube `max_minutes`** (Tifo: 20, its long videos repeat the podcast): durations from
  the Data API's `videos.list` with `YOUTUBE_API_KEY`; without it such a channel is stale.
- **Display**: about 10 items per column, newest first, at most 3 per source; headline,
  source, age, an image when the feed has one. Desktop: four columns in the tables area.
  Phone: one page per column, swiped like the other views.

## Feed quirks
- Record is ISO-8859-1 with titles double-escaped (`&lt;![CDATA[ … ]]&gt;`).
- A Bola has ~330 items and no categories; Zerozero's descriptions hold `{TEAM_LINK|…}`.
- The Guardian's home page 403s a script; its `/football/rss` does not.
