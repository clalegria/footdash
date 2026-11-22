# Highlights
Link each finished match to an official highlight video. Channel findings:
`docs/sources.md`.

- DECIDED: poll YouTube RSS (`feeds/videos.xml?channel_id=` or `?playlist_id=`), no key;
  channels per competition in `config/highlight-channels.yaml`.
- DECIDED: each ingest run accumulates matches into `data/highlights.json`, keeping 14 days.
- DECIDED: optional YouTube Data API `playlistItems.list` (1 unit); never `search.list`
  (100 units).
- DECIDED: a match's video has both teams' names or aliases (`config/teams.yaml`) in the
  title and was published 0–72 h after kickoff. No match → show nothing, never a guess.
- OPEN: geo-blocking matters on a phone in Portugal, not on the runner; check by hand.
