// Reads what a client sends for a saved title. Pure; tests/watch.test.ts.

import { LIST_COLORS } from '../colors'
import {
    LIST_ROLES, LIST_VISIBILITIES, MEDIA_TYPES, WATCH_RATINGS, WATCH_STATUSES,
    type ListInput, type ListVisibility, type MediaType, type Progress, type WatchRating, type WatchState, type WatchStatus,
} from './types'

const isEpisodeNumber = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0 && (n as number) < 10_000

function isDate(v: unknown): v is string {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
    const d = new Date(`${v}T00:00:00Z`)
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
}

/** Progress as we store it (sorted, no doubles), or null when it isn't valid. */
function parseProgress(v: unknown): Progress {
    if (!v || typeof v !== 'object') return null
    const { season, episode, watched } = v as Record<string, unknown>
    if (!isEpisodeNumber(season) || !isEpisodeNumber(episode)) return null
    if (!watched || typeof watched !== 'object' || Array.isArray(watched)) return null
    const seasons = Object.entries(watched)
    if (seasons.length > 200) return null
    const clean: Record<number, number[]> = {}
    for (const [key, list] of seasons) {
        if (!/^[1-9]\d{0,3}$/.test(key)) return null
        if (!Array.isArray(list) || !list.length || list.length > 5000 || !list.every(isEpisodeNumber)) return null
        clean[Number(key)] = Array.from(new Set(list)).sort((a, b) => a - b)
    }
    return clean[season]?.includes(episode) ? { season, episode, watched: clean } : null
}

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/

/** The whole state, or null when any part of it isn't valid. */
export function parseWatchState(body: unknown): WatchState | null {
    if (!body || typeof body !== 'object') return null
    const { status, watchedOn = null, progress = null, againAt = null } = body as Record<string, unknown>
    if (!WATCH_STATUSES.includes(status as WatchStatus)) return null
    if (watchedOn !== null && !isDate(watchedOn)) return null
    if (againAt !== null && (typeof againAt !== 'string' || !ISO_TIME.test(againAt) || Number.isNaN(Date.parse(againAt)))) return null
    const state = { status: status as WatchStatus, watchedOn, ...(status === 'watched' && againAt && { againAt }) }
    if (progress === null) return { ...state, progress: null }
    const parsed = parseProgress(progress)
    return parsed && { ...state, progress: parsed }
}

/** A rating, null (= clear it), or undefined when it isn't valid. */
export function parseRating(v: unknown): WatchRating | null | undefined {
    return v === null || WATCH_RATINGS.includes(v as WatchRating) ? (v as WatchRating | null) : undefined
}

/** Row ids arrive as strings (BIGINT). */
export const isRowId = (v: unknown): v is string => typeof v === 'string' && /^\d{1,18}$/.test(v)

export const MAX_LIST_NAME = 60

/** A list form's fields, or null when any isn't valid. */
export function parseListInput(body: unknown): ListInput | null {
    if (!body || typeof body !== 'object') return null
    const { name, visibility, color, participants } = body as Record<string, unknown>
    if (typeof name !== 'string' || !name.trim() || name.trim().length > MAX_LIST_NAME) return null
    if (!LIST_VISIBILITIES.includes(visibility as ListVisibility)) return null
    if (typeof color !== 'string' || !LIST_COLORS.some((c) => c.hex === color)) return null
    if (!Array.isArray(participants) || participants.length > 100) return null
    const people = new Map<string, ListInput['participants'][number]>()
    for (const p of participants) {
        const userId = String(p?.userId ?? '')
        if (!isRowId(userId) || p.role === 'owner' || !LIST_ROLES.includes(p.role)) return null
        people.set(userId, { userId, role: p.role })
    }
    return { name: name.trim(), visibility: visibility as ListVisibility, color, participants: Array.from(people.values()) }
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
