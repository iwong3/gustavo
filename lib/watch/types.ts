// Watch (movie + TV list) types. Leaf module.

export const MEDIA_TYPES = ['movie', 'tv'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]

export const WATCH_STATUSES = ['to_watch', 'watching', 'watched'] as const
export type WatchStatus = (typeof WATCH_STATUSES)[number]

export const WATCH_RATINGS = ['down', 'up', 'two_up'] as const
export type WatchRating = (typeof WATCH_RATINGS)[number]

export type Season = {
    number: number
    year: number | null
    episodes: number
    /** Episode names in order, '' = not known. Missing = never asked for: only
     *  seasons someone is in the middle of have them. */
    names?: string[]
}

export type Episode = { season: number; episode: number }

/** What's been watched of a show: which episodes, by season number and in
 *  order, and the one last marked (always among them). Null = nothing yet. */
export type Progress = (Episode & { watched: Record<number, number[]> }) | null

/** One search result: not in our DB until it's saved. */
export type TitleSearchResult = {
    mediaType: MediaType
    tmdbId: number
    title: string
    year: number | null
    genres: string[]
    posterPath: string | null
}

/** Where a title's page is on each service, as a path on its site. */
export type ServicePaths = Partial<Record<'netflix' | 'hulu' | 'disney' | 'hbo' | 'apple', string>>

/** Everything we keep about a movie or show (media_titles). */
export type MediaTitle = TitleSearchResult & {
    imdbId: string | null
    endYear: number | null
    runtimeMinutes: number | null
    overview: string | null
    seasons: Season[]
    creators: string[]
    cast: string[]
    trailerKey: string | null
    providers: string[]
    /** Null = not known (yet); titles saved on the device before Dec 2026 lack it. */
    servicePaths?: ServicePaths | null
    imdbRating: number | null
    rtScore: number | null
}

/** What everyone on a list shares about one of its titles. */
export type WatchState = {
    status: WatchStatus
    /** YYYY-MM-DD */
    watchedOn: string | null
    progress: Progress
    /** Watched, but back on the watchlist since then (ISO time): it's on both
     *  sides. This list's own; no rewatch is ever dated. */
    againAt?: string | null
}

export const LIST_ROLES = ['owner', 'admin', 'editor', 'viewer'] as const
export type ListRole = (typeof LIST_ROLES)[number]

export const LIST_VISIBILITIES = ['participants', 'all_users'] as const
export type ListVisibility = (typeof LIST_VISIBILITIES)[number]

export type WatchPerson = {
    id: string
    firstName: string
    initials: string | null
    iconColor: string | null
}

export type WatchList = {
    id: string
    /** Raw name; show listName() (someone else's Watchlist needs theirs). */
    name: string
    /** The Watchlist everyone has: can't be renamed or deleted. */
    isBuiltin: boolean
    visibility: ListVisibility
    /** Hex; one of LIST_COLORS. */
    color: string
    createdAt: string
    /** Concurrency token for edits. */
    updatedAt: string
    /** Yours on it; null = you're only looking. */
    role: ListRole | null
    /** Owner first. */
    participants: (WatchPerson & { role: ListRole })[]
}

/** One title on one list. */
export type WatchEntry = WatchState & {
    id: string
    listId: string
    slug: string
    createdAt: string
}

export type TitleRating = { userId: string; slug: string; rating: WatchRating }

/** Everything Watch shows, in one payload: switching lists, the Lists page
 *  and "where do I have this" never wait. */
export type WatchData = {
    userId: string
    /** The list Watch opens on, when it isn't your Watchlist. */
    pinnedId: string | null
    lists: WatchList[]
    /** Newest first. */
    entries: WatchEntry[]
    /** By slug ("tv-83867"). */
    titles: Record<string, MediaTitle>
    ratings: TitleRating[]
}

/** An entry with its title and ratings, ready to show. */
export type WatchItem = WatchEntry & {
    title: MediaTitle
    /** Yours. */
    rating: WatchRating | null
    /** The list's participants', in their order. */
    ratings: { userId: string; rating: WatchRating }[]
}

export type ListInput = {
    name: string
    visibility: ListVisibility
    /** Hex; one of LIST_COLORS. */
    color: string
    /** Everyone but the owner. */
    participants: { userId: string; role: Exclude<ListRole, 'owner'> }[]
}
