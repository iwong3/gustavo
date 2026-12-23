# Watch (movies + TV)

`/gustavo/watch` — shared lists of what to watch and what you've watched, open
to anyone who can sign in. Built Dec 2026. The tab may later merge with
Games, so pages and data don't depend on it.

## Data

- `media_titles` — shared cache, one row per movie/show (TMDB + OMDb).
  `watch_lists` + `watch_list_participants` — lists and who's on them.
  `watchlist_items` — a title on a list: status, watched date, progress.
  `title_ratings` — one per person per title. See schema.md.
- **One payload** (`WatchData`, `GET /api/watch`): every list you can see, its
  entries, the titles and the ratings. Lists, counts, search tags and title
  pages all read it, so switching lists is instant.
- **TMDB** (`lib/watch/tmdb.ts`, `TMDB_READ_TOKEN`): search, covers, genres,
  seasons, cast, trailer, US streaming. **OMDb** (`lib/watch/omdb.ts`,
  `OMDB_API_KEY`): IMDb + Rotten Tomatoes scores by IMDb id. OMDb never blocks
  anything: no key, limit reached or unknown title just means no scores.
- **Refresh** (`lib/watch/titles.ts`): opening a title shows what's saved, always
  fetches it again, and updates the page and its rows. Lists never refresh
  (OMDb allows 1,000 lookups a day), except on opening Watch
  (`POST /api/watch/refresh`): scores OMDb never answered for, and TMDB data for
  running shows in Watching now, both shown as they come in. Titles nobody
  opens are re-fetched in the background after 150 days, as TMDB limits
  caching to about 6 months.
- OMDb has no RT score for most shows. Its refusals (bad key, limit) are logged.
- Titles are stored only when saved; opening a search result reads TMDB live.
- Covers load straight from `image.tmdb.org`, not next/image or Blob (quotas).

## Lists and sharing (`data.ts` client, `lists.ts` server; `tests/watch-lists.test.ts`)

- Everyone has a built-in **Watchlist** (made on first visit): name locked, never
  deleted, shareable like any other. New lists: visible to all users, with only
  their creator on them.
- **Roles** as on trips, but `users.is_admin` bypasses nothing here. Owner/admin
  edit the list; editors add titles and change status; viewers, and anyone
  looking at an "All users" list, only look. Only the owner deletes.
- **Watch opens on** the pinned list if you can still see it, else your Watchlist.
- **Shared by the list**: status, date, progress. **Yours**: the rating, shown on
  every list the title is on. You see someone's rating only through a list you
  can see that has the title and them on it.
- **Marking watched** spreads to your other lists with that title (the ones you
  can edit). Any other change, and Undo (`onlyHere`), stays on one list.
- **A Watchlist's name is by whose it is** (`listName`): run by several people
  (owner + anyone who can edit) it's "Watchlist (Ivan & Jenny)" to everyone,
  shown in the header as "Watch" + their faces (`sharedWith`). Otherwise yours is
  "Watchlist" and someone else's "Jenny's watchlist", hidden while empty.

## Rules (`lib/watch/`, tested in `tests/watch.test.ts`)

- **Progress is the exact episodes seen** (`watched_episodes`), as shows aren't
  always watched in order, plus **where you are**: the one last marked.
  Tapping an episode turns only that one on or off; a season's box does all of
  it. "Mark 1–6 watched too" shows while the ones right before where you are
  are unwatched. Specials (season 0) are ignored.
- **Up next** is the first unwatched episode after where you are; skipped ones
  before it never come up. Going back to an earlier episode moves you there;
  marking a whole earlier season doesn't (that's catching the list up).
- Seeing all of an **ended** show marks it watched. Catching up on a running
  one, or with some skipped, leaves it in Watching ("All caught up"); new
  episodes then show up as next. Marking that one finished keeps what was
  skipped; marking a show watched before that fills in every episode.
- Ratings are Netflix-style: `down` / `up` / `two_up`, always optional.
- A minimum-IMDb filter hides titles with no score.
- Every update sends the item's whole state; client mutations run one at a
  time in tap order (`hooks/use-watchlist.ts`, React Query `scope`).

## Pages

- `/watch` and `/watch/lists/[listId]` are the same screen (`WatchListView`).
  The name in the header opens `/watch/lists` (yours, then other people's; pin,
  edit, + for a new one). The form is `list-form.tsx`; people and roles are
  `ParticipantsField`, shared with the trip form.
- **List screen** — SidePager: To watch | Watched (header `WatchSideRail`). A row's
  check opens the week strip on today (`WhenWatched`), so marking watched is
  always two taps ("No date" there marks it watched
  without one; those sit last on Watched, under "No date"); then `RatePrompt` shows for 6s.
- **One search field** on top (`watch-search.tsx`) covers both your list and
  TMDB: results take the lists' place, best match first, each saying where you
  have it, other lists included. "On your lists" narrows it (local, instant). Adding returns to the
  list with the new title lit up; from Watched, Add asks for the date first.
  The text lives in `watch-view-store` and survives opening a title, not
  leaving Watch. On a list you can't edit it only searches that list.
- `/watch/[id]` — id is `movie-<tmdb id>` / `tv-<tmdb id>`, not our row id, so
  unsaved titles open too; picking a status there saves it. `?list=` says which
  list it was opened from (`useTitleHref`), and back returns there. "Your lists"
  adds it to another one.
- **Status** has no control of its own: a movie is "Mark watched", then one
  "Watched <date> · Edit" line (Edit can change or remove the date). Shows follow their episodes. Movies are never
  "watching" (`isWatching`; older saves may still say so).
- **Rating** (`RatingPicker`): your icon beside the poster, expanding into all
  three when tapped. Its box is as tall as the person's icon. Others on the list
  sit beside it.
- **Titles are tickets** (`Ticket` in `watch-bits.tsx`) on both sides and in
  search: the stub past the dashed line acts (mark watched, next episode, Add),
  and is the date once watched. Three lines: title, details, `RatingsLine` (scores,
  then people's ratings or the streaming service). Rows stay as tall as the
  cover. No "Movie"/"TV" once anything else is known; shows give their run
  ("2012–2016", "2012–" while running). On a title's page, seasons and strips sit
  straight on the page, edge to edge (`flatListSx` / `bandSx`): no cards inside
  cards.
- **Logos, not names** (`watch-logos.tsx`): IMDb, a tomato (splat under 60%) and
  streaming services. Services' come from TMDB's list of all of them
  (`GET /api/watch/providers`, cached a day), matched by name; no logo = the name.
- **List color** (list form, `LIST_COLORS`): the card on Lists, the header chip,
  date stubs, progress. Set once with `listTintSx`, used as `LIST_TINT`.

## Decisions (Ivan)

No descriptive helper text or data credits on Watch pages: the credit TMDB and
JustWatch require is one line at the bottom of Settings (keep it). No notes,
no "pick for me".

Later: Watch together, year in review, new-season alerts, my streaming
services, trip downloads, recommended-by.
