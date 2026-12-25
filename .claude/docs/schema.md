# Database Schema

> Current through migration **00058**. When you add a migration, update this doc in the same change.

## ER Diagram

```
users
  id BIGINT PK
  email TEXT (unique, nullable)
  name TEXT
  first_name TEXT
  initials TEXT
  avatar_url TEXT
  venmo_url TEXT
  is_admin BOOLEAN (default false)
  default_trip_visibility TEXT (default 'participants')
  default_participant_role TEXT (default 'viewer')
  alphabet_index_side TEXT (default 'right')
  home_opens_on TEXT (default 'trips') -- 'trips' | 'health': Home's starting page
  created_at, updated_at, deleted_at

trips
  id BIGINT PK
  name TEXT
  slug TEXT (unique)
  description TEXT
  start_date DATE
  end_date DATE (nullable) -- NULL = an ongoing trip (e.g. a local eats log): out of the trips-list
                           -- sections (on its Ongoing side), off the departures board, no "Day X of Y".
                           -- Always nullable (00002); app support Dec 2026 — see lib/trip-dates.ts
  visibility TEXT (default 'participants')
  currency TEXT (default 'USD') -- legacy; superseded by trip_currencies, kept until nothing reads it
  created_by BIGINT FK -> users
  created_at, updated_at, deleted_at

trip_participants
  id BIGINT PK
  trip_id BIGINT FK -> trips
  user_id BIGINT FK -> users
  role TEXT (default 'viewer') -- 'owner' | 'editor' | 'viewer'
  joined_at TIMESTAMPTZ
  left_at TIMESTAMPTZ
  UNIQUE(trip_id, user_id)

trip_countries -- countries selected for a trip (00035)
  trip_id BIGINT FK -> trips (CASCADE)
  country_code TEXT
  PK (trip_id, country_code)

trip_currencies -- currencies available on a trip; source of truth for expense form (00035)
  trip_id BIGINT FK -> trips (CASCADE)
  currency_code TEXT
  PK (trip_id, currency_code)

locations
  id BIGINT PK
  trip_id BIGINT FK -> trips
  name TEXT
  lat DOUBLE PRECISION   -- city centroid, geocoding backfill (00040); NULL = never geocoded
  lng DOUBLE PRECISION
  country_code TEXT      -- ISO 3166-1 alpha-2 ("JP"), from the same backfill
  geocoded_at TIMESTAMPTZ
  created_at, deleted_at
  UNIQUE(trip_id, name)
  -- lat/lng/country_code let expenses with NO google_place_id appear on the
  -- trips map as city dots. Filled by scripts/db/backfill-location-geo.js
  -- (--fetch to geocode + review, --apply to write); the app does not geocode
  -- locations at creation.

expense_categories
  id BIGINT PK
  name TEXT (unique)
  created_by BIGINT FK -> users
  slug TEXT (unique, nullable) -- system categories (e.g. 'currency_exchange'); NULL for user-created
  icon TEXT (nullable)  -- Phosphor icon name from lib/category-icons.ts, e.g. 'ForkKnife' (00045)
  color TEXT (nullable) -- '#rrggbb' (00045); NULL icon/color = the default 'Other' look
  created_at, updated_at, deleted_at

expenses
  id BIGINT PK
  trip_id BIGINT FK -> trips
  name TEXT
  date DATE
  cost_original NUMERIC(12,2)      -- amount as entered, in `currency` (this IS the USD value for USD + currency-exchange rows)
  currency TEXT
  cost_converted_usd NUMERIC(12,2) -- NULL for USD expenses AND currency-exchange rows AND conversion errors — see USD-value note below
  exchange_rate NUMERIC(16,8)
  conversion_error BOOLEAN
  category_id BIGINT FK -> expense_categories
  location_id BIGINT FK -> locations
  paid_by BIGINT FK -> users
  notes TEXT
  reported_by BIGINT FK -> users
  reported_at TIMESTAMPTZ
  google_place_id TEXT FK -> place_details (nullable)
  local_currency_received NUMERIC(12,2) -- only for currency exchange expenses: local amount CHARGED (cash + any ATM fee)
  exchange_fee_local NUMERIC(12,2)      -- only for currency exchange expenses (00048): the ATM fee inside local_currency_received,
                                        -- in local currency; NULL = none. Cash received = charged − fee. Banks refund it, so its
                                        -- USD value is excluded from spend (rate stays charged / USD paid ⇒ debts unaffected)
  tax_refund_company TEXT (nullable) -- set = tax free; free text, the form's dropdown offers names used on any trip (00049)
  tax_refund_usd NUMERIC(12,2) (nullable, >= 0) -- refund amount, USD only (refunds land on a card); debts split on net cost, spend totals stay gross (00049)
  custom_leftover TEXT (nullable) -- custom split: who takes what the amounts don't cover — 'rest' (people without an amount) | 'everyone'; NULL = 'everyone' (00051)
  created_at, updated_at, deleted_at

  -- USD VALUE of an expense (spend totals, debts, the trips map): never just read
  -- cost_converted_usd — it is NULL for USD expenses (the amount lives in
  -- cost_original), for currency-exchange rows, and on conversion errors. Use
  -- lib/spend.ts getExpenseUsdValue (USD / currency_exchange -> cost_original;
  -- else payer's blended rate, falling back to cost_converted_usd). SQL shortcut
  -- for a good-enough total (skips the blended-rate refinement):
  --   SUM(CASE WHEN currency='USD' THEN cost_original ELSE COALESCE(cost_converted_usd,0) END)
  -- (Summing cost_converted_usd alone silently reads $0 for all-USD data — the
  --  bug that made the trips map show "$0 spent".)
  -- SPEND SUMMARIES (totals, category/day/place breakdowns, per-person shares) use
  -- lib/spend.ts computeSpendAttribution instead: in a currency the trip has exchanges
  -- in, local-currency expenses draw down the payer's exchanged cash, so the cash is
  -- counted once (exchange leftover + categories), capped at what was exchanged, and
  -- refunded fees are excluded. Debts and per-expense display keep getExpenseUsdValue.

expense_participants
  id BIGINT PK
  expense_id BIGINT FK -> expenses (CASCADE)
  user_id BIGINT FK -> users
  covered_by BIGINT FK -> users (nullable) -- set = treated: share absorbed by the coverers, no debt of its own (value = payer id)
  covers BOOLEAN NOT NULL DEFAULT false -- chips in for the treated shares, split evenly across covers rows; none = the payer covers (00047)
  own_amount NUMERIC(12,2) (nullable, > 0) -- custom split: the amount typed in this person's Pays cell, USD expenses only; NULL = none (00050; meaning per expenses.custom_leftover)
  UNIQUE(expense_id, user_id)

settlements -- recorded debt payments between trip participants (00038)
  id BIGINT PK
  trip_id BIGINT FK -> trips
  from_user_id BIGINT FK -> users -- the payer (debtor)
  to_user_id BIGINT FK -> users   -- the receiver (creditor); CHECK <> from_user_id
  amount_usd NUMERIC(12,2) -- CHECK > 0; debts are USD-only
  plan TEXT -- 'fewest' | 'direct' (00041); NULL = legacy, treated as 'fewest'
  note TEXT
  settled_on DATE (default CURRENT_DATE)
  created_by BIGINT FK -> users
  created_at, updated_at, deleted_at

place_details -- cached Google Places metadata (00020, 00039)
  google_place_id TEXT PK
  name TEXT
  address TEXT
  lat, lng DOUBLE PRECISION
  price_level INTEGER -- 0-4
  rating NUMERIC(2,1)
  user_rating_count INTEGER -- (00039) N behind `rating`
  price_range JSONB -- (00039) raw Google {startPrice,endPrice}
  primary_type TEXT
  types JSONB
  website TEXT
  hours_json JSONB
  photo_refs JSONB
  address_components JSONB -- (00039) raw; area display derived in code
  fetched_at, created_at, updated_at

audit_log
  id BIGINT PK
  table_name TEXT
  row_id BIGINT
  action TEXT ('INSERT' | 'UPDATE' | 'DELETE')
  old_data JSONB
  new_data JSONB
  changed_by BIGINT
  changed_at TIMESTAMPTZ

muscle_groups -- seed-only reference; after 00026: "Upper Back" + standalone "Lower Back" groups
  id BIGINT PK
  name TEXT (unique)
  created_at TIMESTAMPTZ

muscle_group_parents
  id BIGINT PK
  child_id BIGINT FK -> muscle_groups
  parent_id BIGINT FK -> muscle_groups
  UNIQUE(child_id, parent_id)

workouts
  id BIGINT PK
  user_id BIGINT FK -> users
  date DATE
  notes TEXT
  created_at, updated_at, deleted_at
  UNIQUE(user_id, date) WHERE deleted_at IS NULL -- one workout per day (00044)

workout_muscle_groups
  id BIGINT PK
  workout_id BIGINT FK -> workouts (CASCADE)
  muscle_group_id BIGINT FK -> muscle_groups
  UNIQUE(workout_id, muscle_group_id)

exercises
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT
  is_bodyweight BOOLEAN (default false)
  created_at, updated_at, deleted_at
  UNIQUE(user_id, name) WHERE deleted_at IS NULL

exercise_muscle_groups
  id BIGINT PK
  exercise_id BIGINT FK -> exercises (CASCADE)
  muscle_group_id BIGINT FK -> muscle_groups
  UNIQUE(exercise_id, muscle_group_id)

workout_exercises
  id BIGINT PK
  workout_id BIGINT FK -> workouts (CASCADE)
  exercise_id BIGINT FK -> exercises
  sort_order INT (default 0)
  weight_lbs NUMERIC (nullable) -- weight lives here, not per-set (00024)
  created_at TIMESTAMPTZ

workout_exercise_sets -- sets only track reps; weight is on workout_exercises
  id BIGINT PK
  workout_exercise_id BIGINT FK -> workout_exercises (CASCADE)
  set_number INT
  reps INT
  UNIQUE(workout_exercise_id, set_number)

supplements
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT
  dosage TEXT
  is_active BOOLEAN (default true)
  daily_doses INT (nullable, CHECK > 0) -- doses/day in the home page's daily stack; NULL = not in the stack (00042)
  sort_order INT (nullable) -- daily-stack position (Home card drag, PUT /supplements/reorder); NULL sorts last, then by name (00046)
  created_at, updated_at, deleted_at

supplement_logs
  id BIGINT PK
  user_id BIGINT FK -> users
  supplement_id BIGINT FK -> supplements
  date DATE
  quantity INT (default 1)
  created_at, updated_at
  UNIQUE(user_id, supplement_id, date)

supplement_events -- stack changes you made (00043)
  id BIGINT PK
  user_id BIGINT FK -> users
  supplement_id BIGINT FK -> supplements
  date DATE -- the device's log day (before 6am = yesterday)
  kind TEXT ('started' | 'stopped' | 'dose_changed')
  daily_doses INT (nullable) -- new value for started/dose_changed; NULL = as needed
  created_at, updated_at, deleted_at

presets -- unified presets across features
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT
  type TEXT ('workout' | 'supplement' | 'diet')
  sort_order INT (default 0) -- user-defined ordering (00027)
  created_at, updated_at, deleted_at
  UNIQUE(user_id, name, type) WHERE deleted_at IS NULL
  -- meal_label was added in 00028 and dropped in 00031: diet presets use the
  -- preset name as the meal group label when applied

preset_muscle_groups
  id BIGINT PK
  preset_id BIGINT FK -> presets (CASCADE)
  muscle_group_id BIGINT FK -> muscle_groups
  UNIQUE(preset_id, muscle_group_id)

preset_exercises
  id BIGINT PK
  preset_id BIGINT FK -> presets (CASCADE)
  exercise_id BIGINT FK -> exercises
  sort_order INT (default 0)
  UNIQUE(preset_id, exercise_id)

preset_supplements
  id BIGINT PK
  preset_id BIGINT FK -> presets (CASCADE)
  supplement_id BIGINT FK -> supplements
  UNIQUE(preset_id, supplement_id)

preset_foods -- diet preset items (00028)
  id BIGINT PK
  preset_id BIGINT FK -> presets (CASCADE)
  food_id BIGINT FK -> foods
  quantity INT (default 1)
  UNIQUE(preset_id, food_id)

foods -- user-defined food library (00028)
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT -- unique per user, case-insensitive, among non-deleted
  is_active BOOLEAN (default true)
  created_at, updated_at, deleted_at

meal_groups -- optional grouping of food logs within a day, e.g. "Chipotle" (00028)
  id BIGINT PK
  user_id BIGINT FK -> users
  date DATE
  label TEXT -- unique per user+date, case-insensitive
  quantity INT (default 1) -- how many times the meal was logged (00030)
  created_at, updated_at

food_logs (00028)
  id BIGINT PK
  user_id BIGINT FK -> users
  food_id BIGINT FK -> foods
  date DATE
  quantity INT (default 1)
  meal_group_id BIGINT FK -> meal_groups (nullable, ON DELETE SET NULL)
  created_at, updated_at
  -- unique per (user, food, date, meal_group) when grouped; per (user, food, date) when standalone

food_groups -- classification tags, e.g. High FODMAP, Probiotic (00033)
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT -- unique per user, case-insensitive, among non-deleted
  color TEXT -- hex, e.g. '#e57373'
  is_active BOOLEAN (default true)
  created_at, updated_at, deleted_at

food_group_members (00033)
  food_group_id BIGINT FK -> food_groups
  food_id BIGINT FK -> foods
  PK (food_group_id, food_id)
  -- no audit trigger: composite PK is incompatible with audit_trigger_func (reads NEW.id)

symptoms -- user-defined symptom library (00029)
  id BIGINT PK
  user_id BIGINT FK -> users
  name TEXT -- unique per user, case-insensitive, among non-deleted
  is_active BOOLEAN (default true)
  created_at, updated_at, deleted_at

symptom_logs (00029)
  id BIGINT PK
  user_id BIGINT FK -> users
  symptom_id BIGINT FK -> symptoms
  date DATE
  notes TEXT
  created_at, updated_at
  UNIQUE(user_id, symptom_id, date)

weight_logs (00034)
  id BIGINT PK
  user_id BIGINT FK -> users
  date DATE -- no unique constraint; flexible logging
  weight_lbs NUMERIC(5,1)
  created_at, updated_at, deleted_at

media_titles (00053) -- shared cache of TMDB/OMDb data, like place_details: no audit, no soft delete
  id BIGINT PK
  media_type TEXT ('movie' | 'tv'), tmdb_id INTEGER -- UNIQUE(media_type, tmdb_id)
  imdb_id TEXT
  title TEXT, release_year INTEGER, end_year INTEGER -- end_year: shows that ended
  runtime_minutes INTEGER, genres TEXT[], overview TEXT, poster_path TEXT
  seasons JSONB -- [{number, year, episodes, names?}], no specials; names = episode names in order, '' unknown (watch.md)
  creators TEXT[], top_cast TEXT[], trailer_key TEXT, providers TEXT[]
  service_ids JSONB (00057) -- {"netflix": "title/123", ...}: its page on each service, from Wikidata; NULL = never answered, {} = none
  imdb_rating NUMERIC(3,1), rt_score INTEGER
  fetched_at, scores_fetched_at -- refreshed after 30 days (watch.md)

watch_lists (00054)
  id BIGINT PK
  name TEXT, is_builtin BOOLEAN -- everyone's own "Watchlist": can't be renamed or deleted
  visibility TEXT ('participants' | 'all_users', default 'all_users')
  color TEXT (00055) -- hex, one of LIST_COLORS (lib/colors.ts)
  created_by BIGINT FK -> users
  created_at, updated_at (concurrency token), deleted_at
  UNIQUE(created_by) WHERE is_builtin AND deleted_at IS NULL

watch_list_participants (00054)
  id BIGINT PK
  list_id BIGINT FK -> watch_lists, user_id BIGINT FK -> users
  role TEXT ('owner' | 'admin' | 'editor' | 'viewer')
  created_at, updated_at, left_at
  UNIQUE(list_id, user_id) WHERE left_at IS NULL

title_ratings (00054) -- one per person per title, whatever lists it's on
  id BIGINT PK
  user_id BIGINT FK -> users, title_id BIGINT FK -> media_titles -- UNIQUE(user_id, title_id)
  rating TEXT (nullable: 'down' | 'up' | 'two_up') -- NULL = cleared
  created_at, updated_at

users.pinned_watch_list_id (00054) FK -> watch_lists -- list Watch opens on; NULL = own Watchlist

watchlist_items (00053; per list since 00054) -- status, date, progress shared by the list
  id BIGINT PK
  list_id BIGINT FK -> watch_lists
  added_by BIGINT FK -> users
  title_id BIGINT FK -> media_titles
  status TEXT ('to_watch' | 'watching' | 'watched')
  watched_on DATE
  watch_again_at TIMESTAMPTZ (00058) -- watched, and put back on the watchlist then; NULL = not
  watched_episodes JSONB (00056) -- {"season": [episode, ...]}, sorted; NULL = nothing yet
  progress_season, progress_episode INTEGER -- the episode last marked (up next follows it); NULL with it
  created_at, updated_at, deleted_at
  UNIQUE(list_id, title_id) WHERE deleted_at IS NULL
```

## Relationships

```
users 1──* trips (created_by)
users 1──* trip_participants
trips 1──* trip_participants
trips 1──* trip_countries / trip_currencies
trips 1──* locations
trips 1──* expenses
users 1──* expenses (paid_by, reported_by)
expense_categories 1──* expenses (category_id)
users 1──* expense_categories (created_by)
locations 1──* expenses
place_details 1──* expenses (google_place_id)
media_titles 1──* watchlist_items
watch_lists 1──* watchlist_items
watch_lists 1──* watch_list_participants *──1 users
users 1──* title_ratings *──1 media_titles
expenses 1──* expense_participants
users 1──* expense_participants (user_id, covered_by)
trips 1──* settlements
users 1──* settlements (from_user_id, to_user_id, created_by)
```

## Permissions Model

### Trip roles
- **owner** — exactly one per trip (the creator). Everything an admin can do, plus delete the trip. Can never be removed or have their role changed.
- **admin** — edit the trip, manage roles (grant/change admin/editor/viewer), add/remove anyone but the owner.
- **editor** — edit the trip, add/edit/delete any expense, manage locations, add/remove editors and viewers. No role management: can't grant admin, remove an admin, or change roles.
- **viewer** — can add expenses and edit/delete only their own (where `reported_by = current user`). Can't manage locations, but saving an expense adds its city if the trip doesn't have it (`lib/trip-locations.ts`).
- Nobody can change their own role (role route). New participants get admin/editor/viewer only — never `owner`. Enforced server-side in `participants/route.ts` + `participants/[userId]/role/route.ts`; the trip form hides what the server would refuse.

### Trip visibility
- **participants** (default) — only trip participants can see the trip.
- **all_users** — any authenticated user can see (but not edit) the trip.

### Admin flag
- `users.is_admin = true` bypasses ALL permission checks (short-circuit in every `can*` function).

### Permission functions (lib/permissions.ts, app/utils/permissions.ts)
| Function | Access granted to |
|----------|-------------------|
| `canViewTrip` | admin, any participant, or anyone when visibility = all_users. Every trip-scoped GET checks it via `getTripAccess` (404 missing trip, 403 not visible) |
| `canEditTrip` | admin, owner, trip admin, editor |
| `canDeleteTrip` | admin, owner |
| `canAddExpense` | owner, editor, viewer (any participant) |
| `canEditExpense` | admin, owner, editor, or reporter |
| `canDeleteExpense` | same as canEditExpense |
| `canManageRoles` | admin, owner, trip admin |
| `canManageLocations` | admin, owner, editor |
| `canEditCategory` | admin, or category creator |
| `canDeleteCategory` | admin, or category creator |

### User default preferences
- `default_trip_visibility` — applied when creating a new trip.
- `default_participant_role` — applied when adding participants to trips the user creates.

## Key Design Decisions

- **BIGINT PKs** — simpler and more efficient than UUID for a single-DB personal app
- **TEXT for role/visibility/currency** — no Postgres ENUMs (can't remove values). Validated in app code.
- **Soft deletes** — `deleted_at TIMESTAMPTZ` on long-lived entities (users, trips, locations, expenses, expense_categories, exercises, supplements, presets, foods, food_groups, symptoms, weight_logs, workouts, watch_lists, watchlist_items). All queries filter `WHERE deleted_at IS NULL`.
- **Expense categories** — global (not trip-scoped), with `created_by` for ownership. System categories have a `slug` (e.g. `currency_exchange`) and `created_by = NULL`; they cannot be renamed or deleted. Soft-deleted categories still display on existing expenses and remain filterable.
- **"Everyone" split detection** — compare expense_participants count to trip_participants count for that trip. No separate flag column.
- **Local-currency spend + exchange fees** — a currency exchange row is a cash pot (USD paid → local charged; `exchange_fee_local` is the refunded ATM fee inside it, 00048). Spend summaries count the cash once: local expenses draw down their payer's pot into their own category, the leftover stays on the exchange rows, overspend is scaled to the cash exchanged (with a warning), and refunded fees are excluded. Applies only to currencies the trip has an exchange in, so older trips keep today's valuation. Math: `computeSpendAttribution()` in `lib/spend.ts`; debts keep `getExpenseUsdValue`. Design: `.claude/docs/plans/plan-local-currency-spend.md`.
- **Covered participants (treats)** — `expense_participants.covered_by` set marks a treated participant: their share accrues no debt of their own. The treated shares split evenly across the expense's `covers = true` rows (the "Cover" column); with no covers rows the payer absorbs them (pre-00047 behavior). Math: `expenseShares()` in `lib/spend.ts`; covered/covers people must be in the split and are mutually exclusive.
- **Custom split amounts (00050, 00051)** — tap someone's Pays amount in the expense form to set it (`expense_participants.own_amount`). What the amounts don't cover — the leftover — goes evenly to `expenses.custom_leftover`: `'rest'` = the people without an amount (the default; an amount is then exactly what that person pays, and if everyone has one they must add up to the cost) or `'everyone'` = everyone in the split on top of their amounts (an amount is then their own items; NULL reads as this — how 00050 splits computed). No amounts = today's even split. Every part is scaled by net/gross when there's a tax refund, then treats move as usual. The API keeps amounts USD-only (non-USD / currency-exchange rows reject them), requires each > 0 and in the split, never over the cost (cents), re-checks when a PUT changes the cost or currency, and keeps stored amounts/leftover when a body omits them (stale PWA clients can't wipe them). Math: `splitParts()` / `expenseShares()` in `lib/expense-shares.ts`.
- **Users without email** — some participants don't have Google accounts. They have `email = NULL` and cannot log in, but can be referenced as payers/participants.
- **Ongoing trips** — `trips.end_date IS NULL` means the trip has no end (a standing log, e.g. "Bay Area Eats"). The trips page keeps them out of Now/Upcoming/Past and lists them on its Ongoing side (a Trips | Ongoing switch in the header, as on Home; ongoing boarding passes); the home Add-expense button picks a trip you're on, then an ongoing trip, then an upcoming one; day-of-trip labels and the departures board skip them. Helpers: `lib/trip-dates.ts`. The API accepts `endDate: null` on create/update.
- **Trip ownership** — `trips.created_by` determines the owner. The owner is also recorded as a participant with `role = 'owner'`.
- **Multi-currency trips (00035)** — `trip_currencies` is the source of truth for the expense form's currency options; `trip_countries` records destinations. Legacy `trips.currency` is backfilled into `trip_currencies` and awaits a drop migration.
- **Google Places (00019–00020, 00039)** — expenses store only `google_place_id`; all place metadata is cached in `place_details` (PK = Google's place id, refreshable via `fetched_at`). Every field comes from ONE Details call made when the place is picked in the expense form — the app never re-fetches a place it already has, which is what keeps Places usage inside the free credit.
  - **`address_components` is stored raw** (00039) and the "Shibuya, Tokyo" area display is derived from it in `lib/place-display.ts`, not at save time. The rule is per-country and Google's field names invert between them — in Japan the ward is the `locality` ("Shibuya City") and the prefecture is `administrative_area_level_1` ("Tokyo"); in the US the ward-equivalent is `sublocality` ("Manhattan"), `locality` is the city ("New York") and admin_1 is the *state*. Storing raw means a wrong country rule is a code fix, never a re-fetch of every place.
  - **Field mask tier**: the mask sits in Google's *Enterprise* SKU (`rating`, `priceLevel`, `priceRange`, `userRatingCount`, `websiteUri`, `regularOpeningHours`). Adding an Atmosphere-tier field (`editorialSummary`, `reviews`) would bump every call to a pricier SKU — check with Ivan first.
- **Optimistic concurrency (00037)** — `updated_at` is the OCC token. A trigger bumps the parent `expenses.updated_at` whenever its `expense_participants` change, so an expense + its participants behave as one aggregate. **The token is millisecond-precision**: Postgres stores microseconds but clients only ever see milliseconds (serialization goes through a JS `Date`), so ALL comparisons must go through `lib/occ.ts` (`occMatchSql` for SQL predicates, `occTokensMatch` for JS). Raw `updated_at = $n` against a client token never matches — this broke all deletes (fixed July 2026; regression test in `tests/occ.test.ts`).
- **Home currency** — always USD for debt calculation.
- **Settlements (00038)** — a recorded payment from_user → to_user offsets the
  debt map as a reverse-direction gross debt (`applySettlements` in `lib/debt.ts`),
  so every debt view reflects it. Only the payer, the receiver, or a trip
  owner/admin (or site admin) can record or undo one; delete is soft (undo on
  the debts page).
- **Settle plans (00041)** — each payment records the plan it was made under
  (`fewest` = simplifyDebts, `direct` = pay who you owe, `lib/debt-proof.ts`).
  A trip never mixes plans: the API rejects a payment in a different plan than
  the trip's live payments (409), so the first settle locks the trip and undoing
  every payment unlocks it.
- **Audit log** — Postgres triggers write to `audit_log`; user attribution via `SET LOCAL audit.changed_by` in transactions (see `lib/db-audit.ts`). Join tables with composite PKs (trip_countries, trip_currencies, food_group_members) have NO audit triggers — `audit_trigger_func()` reads `NEW.id` and blows up without an `id` column (00036).
- **Category looks (00045)** — each expense category stores its own `icon` (a Phosphor name from the curated list in `lib/category-icons.ts`, validated by the API) and `color`, edited in Settings → Categories. Category icons are Phosphor only (one library, so they match); the rest of the UI is Tabler. Expense rows carry them (`categoryIcon` / `categoryColor`, from `lib/expense-rows.ts`); views that only have a category name (refine filters, Insights) read the look off the expenses (`categoryLooksFromExpenses`). Render through `getCategoryLook()`, which falls back to the pre-00045 name mapping for cached data. Before 00045 looks were hard-coded by name, so a renamed or new category went grey. Deleting a category is a soft delete — its expenses keep showing it (the expense join doesn't filter `deleted_at`); it just leaves the picker.
- **One workout per day (00044)** — a partial unique index on `workouts (user_id, date)`. Logging a routine or saving the new-workout form on a day that already has a workout adds its groups / exercises / notes to that workout (`lib/workout-day.ts`); the apply response lists what was added so Undo (PATCH `/api/health/workouts/[id]`) removes only that. Editing a workout onto a taken date is a 409. The migration merged existing same-day pairs into the earliest one and soft-deleted the rest.
- **Workout weight (00024)** — `weight_lbs` lives on `workout_exercises` (one weight per exercise per session); sets track reps only.
- **Supplement runs (00043)** — "Day X" counts the current run of a supplement.
  Runs are derived, not stored (`lib/health/supplement-runs.ts`): a `started`
  event opens one, `stopped` closes it, and 7+ days in a row with no dose ends
  it at the last dose; a later dose opens a new run. A `started` event's
  `updated_at` is its "trusted through" horizon — log gaps before it don't end
  the run (backdated starts; the seed recorded every existing supplement's first
  log as its start, so older sparse logs don't split runs). Editing "Started"
  moves the latest `started` event. The supplements API writes all events;
  dose taps never do. Runs follow **daily-stack membership** only: `daily_doses`
  going 0 → n is `started`, n → 0 is `stopped` (0× is how you stop one — the
  form has no Active toggle; `is_active` is legacy), n → m is `dose_changed`.
  Doses taken while off the stack (as needed) don't make runs.
- **Muscle groups (00026)** — "Back" split into "Upper Back" (targets: Lats, Rhomboids, Traps, Rear Delts) and standalone "Lower Back". Group vs. target is implicit via `muscle_group_parents`.

## Common Query Patterns

### Get all expenses for a trip (with related data)
```sql
SELECT
    e.id, e.name, e.date, e.cost_original, e.currency,
    e.cost_converted_usd, e.exchange_rate, e.conversion_error,
    ec.name AS category_name, e.notes, e.reported_at,
    l.name AS location_name,
    payer.name AS paid_by_name,
    reporter.name AS reported_by_name,
    ARRAY_AGG(DISTINCT participant.name ORDER BY participant.name) AS split_between
FROM expenses e
JOIN users payer ON e.paid_by = payer.id
LEFT JOIN users reporter ON e.reported_by = reporter.id
LEFT JOIN expense_categories ec ON e.category_id = ec.id
LEFT JOIN locations l ON e.location_id = l.id
LEFT JOIN expense_participants ep ON ep.expense_id = e.id
LEFT JOIN users participant ON ep.user_id = participant.id
WHERE e.trip_id = $1 AND e.deleted_at IS NULL
GROUP BY e.id, ec.name, l.name, payer.name, reporter.name
ORDER BY e.date, e.created_at;
```

### Get trip participants with roles
```sql
SELECT u.id, u.name, u.first_name, u.initials, u.email, u.avatar_url, tp.role
FROM trip_participants tp
JOIN users u ON tp.user_id = u.id
WHERE tp.trip_id = $1 AND tp.left_at IS NULL
ORDER BY u.name;
```

### Get trips visible to a user
```sql
SELECT t.* FROM trips t
LEFT JOIN trip_participants tp ON tp.trip_id = t.id AND tp.user_id = $1
WHERE t.deleted_at IS NULL
  AND (tp.user_id IS NOT NULL OR t.visibility = 'all_users')
ORDER BY t.start_date DESC;
```

### Look up user by email (Auth.js sign-in)
```sql
SELECT id, name, email, avatar_url, is_admin FROM users
WHERE email = $1 AND deleted_at IS NULL;
```

## Migration System

- Runner: `scripts/db/migrate.js`
- Files: `database/migrations/NNNNN_description.sql`
- Tracking: `schema_migrations` table (version + applied_at)
- Commands: `pnpm db:migrate` (local, .env.local), `pnpm db:migrate:prod` (Neon, .env.production.local)
- Create new: `pnpm db:create-migration <description>`
- Reset local: `pnpm db:reset`
- **Prod migrations are manual** — run `pnpm db:migrate:prod` around the deploy; nothing in Vercel runs them.

## Indexes (highlights)

Every FK used in list queries has an index; partial indexes on `deleted_at IS NULL` for active-row filters; unique partial indexes enforce per-user, case-insensitive name uniqueness on the library tables (exercises, foods, food_groups, symptoms). Notable ones:

| Index | Table | Purpose |
|-------|-------|---------|
| idx_expenses_trip_date | expenses | Expenses by trip + date |
| idx_expenses_google_place (partial) | expenses | Expenses by place |
| idx_food_logs_grouped / _standalone (unique, partial) | food_logs | Dedup grouped vs standalone logs |
| idx_symptom_logs_unique (unique) | symptom_logs | One log per symptom per day |
| idx_weight_logs_user_date | weight_logs | Weight history per user (date DESC) |
| idx_meal_groups_user_date_label (unique) | meal_groups | One label per user per day |
| idx_foods_user_name (unique, partial, lower()) | foods | Case-insensitive name per user |
