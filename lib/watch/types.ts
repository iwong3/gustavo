// Watch (movie + TV list) types. Leaf module.

export const MEDIA_TYPES = ['movie', 'tv'] as const
export type MediaType = (typeof MEDIA_TYPES)[number]

export const WATCH_STATUSES = ['to_watch', 'watching', 'watched'] as const
export type WatchStatus = (typeof WATCH_STATUSES)[number]

export const WATCH_RATINGS = ['down', 'up', 'two_up'] as const
export type WatchRating = (typeof WATCH_RATINGS)[number]

export type Season = { number: number; year: number | null; episodes: number }

/** Watched up to and including this episode. Null = nothing yet. */
export type Progress = { season: number; episode: number } | null

/** One search result: not in our DB until it's saved. */
export type TitleSearchResult = {
    mediaType: MediaType
    tmdbId: number
    title: string
    year: number | null
    genres: string[]
    posterPath: string | null
}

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
    imdbRating: number | null
    rtScore: number | null
}

/** A saved title: the person's own state plus the shared title data. */
export type WatchItem = {
    id: string
    status: WatchStatus
    rating: WatchRating | null
    /** YYYY-MM-DD */
    watchedOn: string | null
    progress: Progress
    createdAt: string
    title: MediaTitle
}

/** The parts of an item a person can change. */
export type WatchState = Pick<WatchItem, 'status' | 'rating' | 'watchedOn' | 'progress'>
