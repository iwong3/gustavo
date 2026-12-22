// Reads what a client sends for a saved title. Pure; tests/watch.test.ts.

import {
    MEDIA_TYPES, WATCH_RATINGS, WATCH_STATUSES,
    type MediaType, type WatchRating, type WatchState, type WatchStatus,
} from './types'

const isEpisodeNumber = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 10_000

function isDate(v: unknown): v is string {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
    const d = new Date(`${v}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}

/** The whole state, or null when any part of it isn't valid. */
export function parseWatchState(body: unknown): WatchState | null {
    if (!body || typeof body !== 'object') return null
    const { status, rating = null, watchedOn = null, progress = null } = body as Record<string, unknown>
    if (!WATCH_STATUSES.includes(status as WatchStatus)) return null
    if (rating !== null && !WATCH_RATINGS.includes(rating as WatchRating)) return null
    if (watchedOn !== null && !isDate(watchedOn)) return null
    if (progress !== null) {
        if (typeof progress !== 'object') return null
        const p = progress as Record<string, unknown>
        if (!isEpisodeNumber(p.season) || !isEpisodeNumber(p.episode)) return null
        return {
            status: status as WatchStatus,
            rating: rating as WatchRating | null,
            watchedOn,
            progress: { season: p.season, episode: p.episode },
        }
    }
    return { status: status as WatchStatus, rating: rating as WatchRating | null, watchedOn, progress: null }
}

export type TitleRef = { mediaType: MediaType; tmdbId: number }

/** A title's page id: "tv-83867". Works before it's saved, so it isn't our row id. */
export const titleSlug = (t: TitleRef) => `${t.mediaType}-${t.tmdbId}`

export function parseTitleRef(mediaType: unknown, tmdbId: unknown): TitleRef | null {
    const id = Number(tmdbId)
    if (!MEDIA_TYPES.includes(mediaType as MediaType)) return null
    if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) return null
    return { mediaType: mediaType as MediaType, tmdbId: id }
}

export function parseTitleSlug(slug: string): TitleRef | null {
    const m = slug.match(/^(movie|tv)-(\d+)$/)
    return m ? parseTitleRef(m[1], m[2]) : null
}
