# Watch (movies + TV)

`/gustavo/watch` — a private to-watch / watching / watched list per person,
open to anyone who can sign in. Built Dec 2026. The tab may later merge with
Games, so pages and data don't depend on it.

## Data

- `media_titles` — shared cache, one row per movie/show (TMDB + OMDb).
  `watchlist_items` — what a person saved: status, rating, watched date,
  progress. See schema.md.
- **TMDB** (`lib/watch/tmdb.ts`, `TMDB_READ_TOKEN`): search, covers, genres,
  seasons, cast, trailer, US streaming. **OMDb** (`lib/watch/omdb.ts`,
  `OMDB_API_KEY`): IMDb + Rotten Tomatoes scores by IMDb id. OMDb never blocks
  anything: no key, limit reached or unknown title just means no scores.
- **Refresh** (`lib/watch/titles.ts`): data over 30 days old is re-fetched when
  the title is opened, plus up to 5 stale titles in the background (`after`)
  each time anyone loads their list. TMDB limits how long data may be cached
  (about 6 months). Missing scores are retried after a day.
- Titles are stored only when saved; opening a search result reads TMDB live.
- Covers load straight from `image.tmdb.org`, not next/image or Blob (quotas).

## Rules (`lib/watch/`, tested in `tests/watch.test.ts`)

- **Progress is a position** ("watched up to S2 E3"), not a row per episode.
  Tapping episode N marks everything through N; tapping the latest one takes
  it back. Specials (season 0) are ignored.
- Finishing the last episode of an **ended** show marks it watched. Catching
  up on a running one leaves it in Watching ("All caught up"); new episodes
  then show up as next.
- Ratings are Netflix-style: `down` / `up` / `two_up`, always optional.
- A minimum-IMDb filter hides titles with no score.
- Every update sends the item's whole state; client mutations run one at a
  time in tap order (`hooks/use-watchlist.ts`, React Query `scope`).

## Pages

- `/watch` — SidePager: To watch | Watched (header `WatchSideRail`). A row's
  check opens the week strip on today (`WhenWatched`), so marking watched is
  always two taps; then `RatePrompt` shows for 6s.
- **One search field** on top (`watch-search.tsx`) covers both your list and
  TMDB: results take the lists' place, best match first, each saying where you
  have it. "On your list" narrows it (local, instant). Adding returns to the
  list with the new title lit up; from Watched, Add asks for the date first.
  The text lives in `watch-view-store` and survives opening a title, not
  leaving Watch.
- `/watch/[id]` — id is `movie-<tmdb id>` / `tv-<tmdb id>`, not our row id, so
  unsaved titles open too; picking a status there saves it.

- **Status** has no control of its own: a movie is "Mark watched", then one
  "Watched <date> · Edit" line. Shows follow their episodes. Movies are never
  "watching" (`isWatching`; older saves may still say so).
- **Rating** (`RatingPicker`): your icon beside the poster, expanding into all
  three when tapped. Its box is as tall as the person's icon.
- Lists, seasons and strips sit straight on the page, edge to edge
  (`flatListSx` / `bandSx`): no cards inside cards.

## Decisions (Ivan)

No descriptive helper text or data credits on Watch pages: the credit TMDB and
JustWatch require is one line at the bottom of Settings (keep it). No notes,
no "pick for me".

Later: Watch together, year in review, new-season alerts, my streaming
services, trip downloads, recommended-by.
