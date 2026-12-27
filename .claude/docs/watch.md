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
- **Wikidata** (`lib/watch/wikidata.ts`, free, no key): where the title is on each
  streaming service (`servicePaths`), fetched with the scores and as optional.
- **Refresh** (`lib/watch/titles.ts`): opening a title shows what's saved, always
  fetches it again, and updates the page and its rows. Lists never refresh
  (OMDb allows 1,000 lookups a day), except on opening Watch
  (`POST /api/watch/refresh`): scores OMDb never answered for, and TMDB data for
  running shows in Watching now, both shown as they come in. Titles nobody
  opens are re-fetched in the background after 150 days, as TMDB limits
  caching to about 6 months.
- **Episode names** (`Season.names`): asked for only for the season someone is
  in the middle of (`seasonToName`), by that same refresh, and again when one
  is started. Refreshing a title keeps them (`keepNames`). A row without one
  says "Up next: S1 E5".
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
  can edit), but only a movie or a whole show (`reachesOtherLists`): part of one
  would overwrite a list that's further along. Any other change, and Undo (`onlyHere`), stays on one list.
- **Seen it, want it again** (`againAt`, `watch_again_at`): something watched can go back on the
  watchlist. It's then on both sides, its date and rating untouched; no rewatch is ever dated.
  It's each list's own: watched, spreading, neither sets nor clears it on another. Any other
  status clears it. "Watch again" on the title page turns it on and off; so does Add in
  search on the Watchlist side, where a list's checkbox means its watchlist (`onWatchlist`)
  and unticking a seen title keeps it in Watched.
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
- **A show is "watching" only in the middle of a season** (`seasonUnderway`: the
  season up next is in has something seen). Finishing any season makes it
  watched: today by its last episode, on no date by the season's box (that's
  catching the list up; a date already there stays). Marking an episode of
  another brings it back. A new season
  coming out doesn't. Older saves are read by this rule too (`settled`), as
  watched on no known date; nothing was migrated.
- **Stopping mid-season**: "Maybe later" = back to To watch, "Not for me" =
  watched + thumbs down. Both keep your place, so neither needs its own status:
  watched mid-season reads "Stopped at S1 E6" (`partSeenText`). Taking Watched
  back on a partly seen show keeps it too ("Next: season 4").
- Marking a whole show watched fills in every episode, unless you were caught up
  with some skipped.
- Ratings are Netflix-style: `down` / `up` / `two_up`, always optional.
- Every update sends the item's whole state; client mutations run one at a
  time in tap order (`hooks/use-watchlist.ts`, React Query `scope`).

## Pages

- **The whole app is dressed for Watch on its pages** (`isWatchPath`, `sign-line.ts`):
  search bar, filter button, + and dock are little red signs with a brass
  line (the dock has a lamp shining on the tab you're on), and whatever's picked or done is a brass plate (`BRASS_PLATE`), never flat
  yellow. The header chip, back button and switch are plaques (`plaqueSx`: cut corners,
  a double line, the chip's inner one in the list's color), all as tall as Gus; the switch
  underlines the side you're on (`DIAMOND_LINE`) and shows the other as an icon.
  The corner Gus is the brass one from Now showing (`GusMedallion`). The
  shared parts take it as a prop (`sign` on `DockTabBar`, `signFont` on `SideRail`, `look` on
  `HeaderTitle`); `PageActionBar` reads the path.
- **The room** (`room.tsx`): the page is a dark theater, walls with faint
  fans (no spotlights: tried, taken out). It's one fixed layer in the app shell (`Room`), and the header and
  `#main-scroll` are see-through over it, so it fades in only on the way into Watch.
  `ROOM` picks how dark it is (`LEVELS`). Text straight on the walls is `wallText` /
  `wallSoft` (`onWallsSx`); tickets, buttons and forms (`playbillSx`) stay light with
  black text, so a white button inside `onWallsSx` sets its own color. A page lifted
  by `SwipeBack` paints its own piece of wall.
- `/watch` and `/watch/lists/[listId]` are the same screen (`WatchListView`).
  The name in the header opens `/watch/lists` (yours, then other people's; pin,
  edit, + for a new one). The form is `list-form.tsx`; people and roles are
  `ParticipantsField`, shared with the trip form.
- **List screen** — SidePager: Watchlist | Watched (header `WatchSideRail`).
  Opens on Watchlist; a trip to a title's page and back keeps the side
  (`useResetWatchSide`, in the app shell), as does a URL with `?side=`.
  Watchlist is two art deco theater signs (`Marquee`, in `marquee.tsx`): small
  hot bulbs that light what's around them, and stepped brass tops drawn as SVG
  (`sign-top.tsx`: the middle keeps its size, only the shoulders stretch). Names
  are in Limelight (`app/fonts/watch.ts`), used otherwise only in the filter/sort menus,
  Watched's Movies | TV sign, section names and the header chip. **Now showing** (`grand`,
  red, a brass Gustavo with searchlights at its peak; shows mid-season; every
  bar the same width; the row names the next episode, so the
  check beside it reads as "seen that one", and a toast can undo it; a thin brass ring with no shadow, lit like a bulb when tapped) and
  **Coming soon** (`low`, black, the quieter one; posters in notched brass frames
  under lamps, three across, the light falling down each cover: `LitFrame`).
  Posters have no
  check: marking a movie watched is on its page. Watched shows movies or TV,
  never both (`WatchedKindSwitch`, a sign whose other half is unlit; opens on
  movies unless only shows are watched, `watchedKind`; clearing the filters
  keeps it, search ignores it), in a list by month,
  each title the same card as a search result, with the day on a little red plaque beside its name (`smallPlaqueSx`: one brass line, plain lettering; a double-lined stub was too much).
  Both sides filter and sort with the Expenses menu (`watch-refine.tsx`, from
  `components/menu/refine-parts.tsx`): the button beside the search field swaps
  the side for its panel, with Reset and Done in the tab bar's place; a line on
  Coming soon's sign, or above the watched list, says what's on. It's dressed
  for Watch (`LOOK`): the button and the sort in use are little signs, the lists
  have the tickets' red line, each pick is a stud. Pick any number of each.
  Watchlist: type, genre, streaming service (one filter however TMDB names it,
  `serviceKey`; A–Z with logos, while genres go most common first); it touches only Coming soon. Watched: rating. There's no
  minimum score: IMDb is a sort. Tap a sort again to flip it (`sortToWatch`,
  `sortWatched`); no score or year goes last either way. Sorting Watched by
  anything but date drops the months for one list with full dates. The button is away while search results
  show, since it doesn't touch them.
  After something's marked watched here, `RatePrompt` shows for 6s.
- **One search field** on top (`watch-search.tsx`), a little theater sign
  (`littleSignSx`, its brass line lit while you type), covers both your list and
  TMDB: results take the lists' place, best match first, each saying where you
  have it, other lists included. On Watched, "On your lists" narrows it (local,
  instant); that choice shows as soon as you're in the field, before typing. The
  Watchlist side has no such choice. With one
  list, adding returns to it with the new title lit up. With several, it adds to
  this list, stays on the results and opens a checkbox for each list
  (`ListChecks`, the title page's too); titles already here get the same button.
  From Watched, Add works like the title page's
  Watched button and stays on the results, for logging several: it saves today,
  the plus becomes a check with the date, and the ratings and week open in the
  ticket (`LogWatched`).
  The text lives in `watch-view-store`; results sit in the pager as the side you searched from, so a swipe
  still switches sides, which ends the search (`leaving` keeps them up for the slide). It survives opening a title, not
  leaving Watch. On a list you can't edit it only searches that list.
- `/watch/[id]` — id is `movie-<tmdb id>` / `tv-<tmdb id>`, not our row id, so
  unsaved titles open too; marking one watched saves it. `?list=` says which
  list it was opened from (`useTitleHref`), and back returns there.
- **Title page order** (`title-detail.tsx`): trailer, buttons, scores and
  services, description (two lines, "More"), episodes, cast. Nothing is in a
  card. The trailer is YouTube's own picture of it (`i.ytimg.com`, free, no
  key), on the screen of a small art deco theater
  (`TheaterScreen`, in `theater.tsx`): a card with the signs' stepped top, brass
  lines all the way round, and three curved rows of shell-backed seats (one
  picture, drawn once), the cover overlapping its bottom edge; no trailer = a
  bigger cover beside the facts.
- **Watched is one button** (`title-actions.tsx`): a tap saves watched today and
  opens it, with the ratings beside and the week below. Every pick saves; there's
  nothing to confirm. Tapping elsewhere closes it, showing everyone's ratings
  (the thumb on their icon; just a thumb on a list of your own) over the date.
  Open, the check takes it back, with Undo: marked on this visit, every list goes
  back to how it was; otherwise only this one changes. Open, one other person's
  rating fits beside the choices; with more, they wait until it's closed.
- **Partway through a show** the button says "Watching", and opens to Finished /
  Maybe later / Not for me in the week's place. "Up next" shows only once started.
  Movies are never "watching" (`isWatching`; older saves may still say so).
- **Lists button**: adds or removes with one tap (Undo on removing); with several
  lists to choose from, it opens a checkbox for each (`ListChecks`).
- **The date strip** is `WhenWatched`: `FormDateField` with `noDate`: the week
  shown (arrows move it a week), "No date" and the calendar over the days. Search uses it too (`flush`).
- **Search results are tickets** (`Ticket` in `watch-bits.tsx`, Watched's rows too), with a thin red line
  inside the edge and studs at the corners (`studLineSx`): the round button at the
  end adds, looking like the ones on a title's page (`roundSx`). The tag saying where you have it
  is a notched cream stub (`giltStubSx`). **Rows** have three lines: title, details, `RatingsLine` (scores,
  then people's ratings or the streaming service). Rows stay as tall as the
  cover. No "Movie"/"TV" once anything else is known; shows give their run
  ("2012–2016", "2012–" while running). No cards inside cards.
- **Logos, not names** (`watch-logos.tsx`): IMDb, a tomato (splat under 60%) and
  streaming services. Services' come from TMDB's list of all of them
  (`GET /api/watch/providers`, cached a day), matched by name; no logo = the name. One per
  service (`oneOfEach`): TMDB also lists price tiers and channels sold through Amazon.
- **A title page's streaming logos open the app** (`ProviderLink`, `serviceLink`): the title there if
  Wikidata knows it, else the service. Tried on a phone: Netflix only opens from its own link
  (`nflx://`); Hulu and Apple TV only from the web link; Prime Video opens but never at the title
  (`aiv://`). Peacock's title links need an id Wikidata lacks. Logos elsewhere aren't links: the row or poster is.
- **List color** (list form, `LIST_COLORS`): the holes of the film strip its
  covers sit on (Lists page; swipe it sideways for the rest of the titles), the line in the header chip, progress. Set once with `listTintSx`, used as `LIST_TINT`.

## Decisions (Ivan)

No descriptive helper text or data credits on Watch pages: the credit TMDB and
JustWatch require is one line at the bottom of Settings (keep it). No notes,
no "pick for me".

Later: Watch together, year in review, new-season alerts, my streaming
services, trip downloads, recommended-by.
