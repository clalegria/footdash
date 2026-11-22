# Calendar feed (ICS)
Replaces the planned separate "favourites + PT TV → Google Calendar" tool.

- DECIDED: ingest writes `favourites.ics` (favourite/followed teams' fixtures, PT channel
  in the event description); Google Calendar subscribes once. No OAuth, no second app.
- DECIDED: Cloudflare Access would block Google's fetcher, so the feed sits on an Access
  bypass path with an unguessable token in its filename. OPEN: which of the two.
- Google refreshes subscribed feeds every 12–24 h on its own schedule; fine for a
  two-week horizon.
