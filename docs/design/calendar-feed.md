# Calendar feed (ICS)
Replaces the planned separate "favourites + PT TV → Google Calendar" tool.

- DECIDED: ingest writes `favourites.ics` (favourite/followed teams' fixtures, PT channel
  in the event description); Google Calendar subscribes once. No OAuth, no second app.
- DECIDED: the site is public, so the feed is a plain file Google can fetch.
- PROPOSED: it is data, so it lives in R2 beside `dashboard.json`, served by the site Worker.
- Google refreshes subscribed feeds every 12–24 h on its own schedule; fine for a
  two-week horizon.
