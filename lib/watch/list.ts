// List filtering, grouping and the short lines of text on Watch rows. Pure;
// tests/watch.test.ts.

import type { MediaTitle, MediaType, WatchItem, WatchRating } from './types'

/** In the middle of it. Shows only: a movie is watched or it isn't (older
 *  saves can still say 'watching' — they count as To watch). */
export const isWatching = (i: WatchItem) => i.status === 'watching' && i.title.mediaType === 'tv'
export const isToWatch = (i: WatchItem) => i.status !== 'watched' && !isWatching(i)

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

export type ToWatchFilters = {
    kind: MediaType | null
    /** Lowest IMDb rating to show; 0 = any (unscored titles included). */
    minImdb: number
    genre: string | null
}

export function filterToWatch(items: WatchItem[], f: ToWatchFilters): WatchItem[] {
    return items.filter(
        ({ title: t }) =>
            (!f.kind || t.mediaType === f.kind) &&
            (!f.minImdb || (t.imdbRating ?? 0) >= f.minImdb) &&
            (!f.genre || t.genres.includes(f.genre))
    )
}

export function filterWatched(
    items: WatchItem[],
    f: { kind: MediaType | null; rating: WatchRating | null }
): WatchItem[] {
    return items.filter(
        (i) =>
            (!f.kind || i.title.mediaType === f.kind) &&
            // On a shared list: anyone's
            (!f.rating || i.ratings.some((r) => r.rating === f.rating))
    )
}

/** Genres present in these items, most common first. */
export function genresOf(items: WatchItem[]): string[] {
    const counts = new Map<string, number>()
    for (const i of items) for (const g of i.title.genres) counts.set(g, (counts.get(g) ?? 0) + 1)
    return Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([g]) => g)
}

/** Watched items by month, newest first. key = YYYY-MM ('' = no date). */
export function groupByMonth(items: WatchItem[]): { key: string; items: WatchItem[] }[] {
    const sorted = [...items].sort(
        (a, b) => (b.watchedOn ?? '').localeCompare(a.watchedOn ?? '') || Number(b.id) - Number(a.id)
    )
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
export function yearsText(t: MediaTitle): string | null {
    if (!t.year) return null
    if (t.mediaType === 'movie' || t.endYear === t.year) return String(t.year)
    return `${t.year}–${t.endYear ?? ''}`
}

export function lengthText(t: MediaTitle): string | null {
    if (t.mediaType === 'movie') return runtimeText(t.runtimeMinutes)
    const seasons = seasonsText(t)
    if (!seasons) return null
    const episodes = t.seasons.reduce((n, s) => n + s.episodes, 0)
    return `${seasons}, ${count(episodes, 'episode')}`
}

export const kindText = (type: MediaType) => (type === 'movie' ? 'Movie' : 'TV')
