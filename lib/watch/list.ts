// List filtering, grouping and the short lines of text on Watch rows. Pure;
// tests/watch.test.ts.

import { onWatchlist } from './data'
import { isAllSeen, nextEpisode, seasonUnderway, totalEpisodes, watchedCount, watchedInSeason } from './progress'
import { plainestName, serviceKey } from './services'
import type { MediaTitle, MediaType, WatchItem, WatchRating } from './types'

/** In the middle of a season. Shows only: a movie is watched or it isn't (older
 *  saves can still say 'watching' — they count as To watch). */
export const isWatching = (i: WatchItem) => i.status === 'watching' && i.title.mediaType === 'tv'
/** Also what's been watched and is wanted again. */
export const isToWatch = (i: WatchItem) => onWatchlist(i) && !isWatching(i)

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Saved titles whose name has every word typed; names starting with it first. */
export function searchItems(items: WatchItem[], text: string): WatchItem[] {
    const query = plain(text.trim())
    if (!query) return []
    const words = query.split(/\s+/)
    const hits = items
        .map((item) => ({ item, name: plain(item.title.title) }))
        .filter(({ name }) => words.every((w) => name.includes(w)))
    const starts = hits.filter((h) => h.name.startsWith(query))
    return [...starts, ...hits.filter((h) => !h.name.startsWith(query))].map((h) => h.item)
}

/** What's picked of each; none = all. A service is its `serviceKey`. */
export type ToWatchPicks = { kinds: MediaType[]; genres: string[]; services: string[] }

/** Titles that are any of what's picked, of each. */
export function filterToWatch(items: WatchItem[], f: ToWatchPicks): WatchItem[] {
    return items.filter(
        ({ title: t }) =>
            (!f.kinds.length || f.kinds.includes(t.mediaType)) &&
            (!f.genres.length || t.genres.some((g) => f.genres.includes(g))) &&
            (!f.services.length || t.providers.some((p) => f.services.includes(serviceKey(p))))
    )
}

/** Movies or shows, never both; no ratings = all. */
export type WatchedPicks = { kind: MediaType; ratings: WatchRating[] }

/** The side Watched shows: the one picked, else movies unless there are only shows. */
export function watchedKind(watched: WatchItem[], picked: MediaType | null): MediaType {
    if (picked) return picked
    return watched.length > 0 && watched.every((i) => i.title.mediaType === 'tv') ? 'tv' : 'movie'
}

export function filterWatched(items: WatchItem[], f: WatchedPicks): WatchItem[] {
    return items.filter(
        (i) =>
            i.title.mediaType === f.kind &&
            // On a shared list: anyone's
            (!f.ratings.length || i.ratings.some((r) => f.ratings.includes(r.rating)))
    )
}

/** Most common first. */
const byCount = <T>(counts: Map<string, T>, countOf: (value: T) => number) =>
    Array.from(counts.entries()).sort((a, b) => countOf(b[1]) - countOf(a[1]) || a[0].localeCompare(b[0]))

/** Genres present in these items, most common first. */
export function genresOf(items: WatchItem[]): string[] {
    const counts = new Map<string, number>()
    for (const i of items) for (const g of i.title.genres) counts.set(g, (counts.get(g) ?? 0) + 1)
    return byCount(counts, (n) => n).map(([g]) => g)
}

/** Streaming services these items are on, most common first. */
export function servicesOf(items: WatchItem[]): { key: string; name: string }[] {
    const names = new Map<string, string[]>()
    for (const i of items) for (const p of i.title.providers) names.set(serviceKey(p), [...(names.get(serviceKey(p)) ?? []), p])
    return byCount(names, (n) => n.length).map(([key, n]) => ({ key, name: plainestName(n) }))
}

export const WATCHED_SORTS = ['date', 'title', 'imdb', 'rt', 'year'] as const
export type WatchedSort = (typeof WATCHED_SORTS)[number]
export const TO_WATCH_SORTS = ['added', 'title', 'imdb', 'rt', 'year'] as const
export type ToWatchSort = (typeof TO_WATCH_SORTS)[number]
export type SortDir = 'asc' | 'desc'

/** Which way each goes when first picked. */
export const sortStart = (sort: WatchedSort | ToWatchSort): SortDir => (sort === 'title' ? 'asc' : 'desc')

const SORT_NUMBERS = {
    imdb: (t) => t.imdbRating,
    rt: (t) => t.rtScore,
    year: (t) => t.year,
} satisfies Partial<Record<WatchedSort, (t: MediaTitle) => number | null>>

/** What has no score or year goes last, whichever way it's sorted. Ties stay
 *  in the order they came. */
function sortBy(items: WatchItem[], sort: Exclude<WatchedSort, 'date'>, dir: SortDir): WatchItem[] {
    const sign = dir === 'asc' ? 1 : -1
    if (sort === 'title') {
        return [...items].sort((a, b) => sign * a.title.title.localeCompare(b.title.title, 'en', { sensitivity: 'base', numeric: true }))
    }
    const value = SORT_NUMBERS[sort]
    return [...items].sort((a, b) => {
        const [x, y] = [value(a.title), value(b.title)]
        if (x === null || y === null) return Number(x === null) - Number(y === null)
        return sign * (x - y)
    })
}

/** `items` as they're saved: newest first. Something seen counts from when it
 *  was put back. */
export function sortToWatch(items: WatchItem[], sort: ToWatchSort, dir: SortDir = sortStart(sort)): WatchItem[] {
    if (sort !== 'added') return sortBy(items, sort, dir)
    const addedAt = (i: WatchItem) => i.againAt ?? i.createdAt
    const newest = [...items].sort((a, b) => addedAt(b).localeCompare(addedAt(a)))
    return dir === 'desc' ? newest : newest.reverse()
}

/** No date goes last too. Ties: latest watched first. */
export function sortWatched(items: WatchItem[], sort: WatchedSort, dir: SortDir = sortStart(sort)): WatchItem[] {
    const byDate = [...items].sort(
        (a, b) => (b.watchedOn ?? '').localeCompare(a.watchedOn ?? '') || Number(b.id) - Number(a.id)
    )
    if (sort !== 'date') return sortBy(byDate, sort, dir)
    if (dir === 'desc') return byDate
    return [...byDate.filter((i) => i.watchedOn).reverse(), ...byDate.filter((i) => !i.watchedOn)]
}

/** Watched items by month, newest first unless told. key = YYYY-MM ('' = no date). */
export function groupByMonth(items: WatchItem[], dir: SortDir = 'desc'): { key: string; items: WatchItem[] }[] {
    const sorted = sortWatched(items, 'date', dir)
    const groups: { key: string; items: WatchItem[] }[] = []
    for (const item of sorted) {
        const key = item.watchedOn?.slice(0, 7) ?? ''
        const last = groups[groups.length - 1]
        if (last && last.key === key) last.items.push(item)
        else groups.push({ key, items: [item] })
    }
    return groups
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function runtimeText(minutes: number | null): string | null {
    if (!minutes) return null
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ')
}

/** "2 seasons, 24 episodes" or "1h 46m". */
export const seasonsText = (t: MediaTitle) => (t.seasons.length ? count(t.seasons.length, 'season') : null)

/** "2012", or a show's run: "2012–2016", "2012–" while it's still going. */
/** "Dec 19", with the year when it isn't this one, or else the weekday if asked. */
export const dayText = (date: string, today: string, weekday = false) =>
    new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
        ...(date.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : weekday ? { weekday: 'short' } : {}),
        month: 'short',
        day: 'numeric',
    })

export function yearsText(t: MediaTitle): string | null {
    if (!t.year) return null
    if (t.mediaType === 'movie' || t.endYear === t.year) return String(t.year)
    return `${t.year}–${t.endYear ?? ''}`
}

/** [1, 2, 3, 5] → "1–3, 5". */
function rangesText(numbers: number[]): string {
    const runs: [number, number][] = []
    for (const n of numbers) {
        const last = runs[runs.length - 1]
        if (last && last[1] === n - 1) last[1] = n
        else runs.push([n, n])
    }
    return runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', ')
}

type Seen = Pick<WatchItem, 'title' | 'progress'>

/** How much of a watched show you saw, when it isn't all of it: "Stopped at
 *  S1 E6", "Seasons 1, 3 of 12". */
export function partSeenText(item: Seen): string | null {
    const { title: { seasons }, progress } = item
    if (!progress || isAllSeen(item)) return null
    const stopped = seasonUnderway(item)?.number
    if (stopped) return `Stopped at S${stopped} E${Math.max(...progress.watched[stopped])}`
    const whole = seasons.filter((s) => s.episodes > 0 && watchedInSeason(s, progress) === s.episodes).map((s) => s.number)
    if (!whole.length) return `${watchedCount(seasons, progress)} of ${totalEpisodes(seasons)} episodes`
    return `Season${whole.length > 1 ? 's' : ''} ${rangesText(whole)} of ${seasons.length}`
}

/** Where you'd pick a show back up: "S1 · 6/12", or "Next: season 4". */
export function resumeText(item: Seen): string | null {
    const { title, progress } = item
    if (!progress) return null
    const season = seasonUnderway(item)
    if (season) return `S${season.number} · ${watchedInSeason(season, progress)}/${season.episodes}`
    const next = nextEpisode(title.seasons, progress)
    return next && `Next: season ${next.season}`
}

export function lengthText(t: MediaTitle): string | null {
    if (t.mediaType === 'movie') return runtimeText(t.runtimeMinutes)
    const seasons = seasonsText(t)
    if (!seasons) return null
    const episodes = t.seasons.reduce((n, s) => n + s.episodes, 0)
    return `${seasons}, ${count(episodes, 'episode')}`
}

export const kindText = (type: MediaType) => (type === 'movie' ? 'Movie' : 'TV')
