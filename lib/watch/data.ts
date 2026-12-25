// Reads and changes WatchData, the one payload every Watch screen works from.
// Pure; shared by the server's rules and the optimistic client. Tests:
// tests/watch-lists.test.ts.

import { isAllSeen, settled } from './progress'
import { titleSlug, type TitleRef } from './state'
import type { ListRole, MediaTitle, WatchData, WatchEntry, WatchItem, WatchList, WatchRating, WatchState } from './types'

// ── Who can do what. No site-admin bypass: a list belongs to its people. ──

/** Add, remove and mark titles. */
export const canEditTitles = (role: ListRole | null) => role === 'owner' || role === 'admin' || role === 'editor'
/** Name, people and visibility. */
export const canManageList = (role: ListRole | null) => role === 'owner' || role === 'admin'
export const canDeleteList = (list: Pick<WatchList, 'isBuiltin' | 'role'>) => list.role === 'owner' && !list.isBuiltin

// ── Lists ──

/** Who runs a shared Watchlist: its owner and everyone who can edit it. Empty
 *  for any other list, and for a Watchlist only its owner can change. */
export function sharedWith(list: Pick<WatchList, 'isBuiltin' | 'participants'>): WatchList['participants'] {
    const editors = list.isBuiltin ? list.participants.filter((p) => canEditTitles(p.role)) : []
    return editors.length > 1 ? editors : []
}

function namesText(names: string[]): string {
    const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} more`] : names
    return `${shown.slice(0, -1).join(', ')} & ${shown[shown.length - 1]}`
}

/** A Watchlist is named by whose it is: "Watchlist (Ivan & Jenny)" when run
 *  together, else "Watchlist" for yours and "Jenny's watchlist" for hers. */
export function listName(list: Pick<WatchList, 'name' | 'isBuiltin' | 'role' | 'participants'>): string {
    const together = sharedWith(list)
    if (together.length) return `${list.name} (${namesText(together.map((p) => p.firstName))})`
    if (!list.isBuiltin || list.role === 'owner') return list.name
    const owner = list.participants.find((p) => p.role === 'owner')
    return owner ? `${owner.firstName}'s watchlist` : list.name
}

/** The list Watch opens on: the pinned one while you can see it, else your own. */
export function homeList(data: WatchData): WatchList | undefined {
    return (
        data.lists.find((l) => l.id === data.pinnedId) ??
        data.lists.find((l) => l.isBuiltin && l.role === 'owner')
    )
}

/** Yours (pinned, then your Watchlist, then oldest first) and other people's.
 *  Someone's Watchlist with nothing on it yet isn't worth a row. */
export function groupLists(data: WatchData): { yours: WatchList[]; others: WatchList[] } {
    const home = homeList(data)?.id
    const rank = (l: WatchList) => (l.id === home ? 0 : l.isBuiltin && l.role === 'owner' ? 1 : 2)
    const sorted = [...data.lists].sort((a, b) => rank(a) - rank(b) || a.createdAt.localeCompare(b.createdAt))
    const used = new Set(data.entries.map((e) => e.listId))
    return {
        yours: sorted.filter((l) => l.role !== null),
        others: sorted.filter((l) => l.role === null && (!l.isBuiltin || used.has(l.id))),
    }
}

// ── Items ──

// Rows are memoized on their item, so an unchanged one keeps its identity
const built = new WeakMap<WatchEntry, WatchItem>()

function buildItem(entry: WatchEntry, title: MediaTitle, rating: WatchRating | null, ratings: WatchItem['ratings']): WatchItem {
    const old = built.get(entry)
    if (
        old && old.title === title && old.rating === rating && old.ratings.length === ratings.length &&
        old.ratings.every((r, i) => r.userId === ratings[i].userId && r.rating === ratings[i].rating)
    ) {
        return old
    }
    const item = { ...settled(entry, title), title, rating, ratings }
    built.set(entry, item)
    return item
}

export function itemsByList(data: WatchData): Map<string, WatchItem[]> {
    const rated = new Map(data.ratings.map((r) => [`${r.userId}:${r.slug}`, r.rating]))
    const people = new Map(data.lists.map((l) => [l.id, l.participants]))
    const map = new Map<string, WatchItem[]>(data.lists.map((l) => [l.id, []]))
    for (const e of data.entries) {
        const title = data.titles[e.slug]
        if (!title) continue
        const ratings = (people.get(e.listId) ?? []).flatMap((p) => {
            const rating = rated.get(`${p.id}:${e.slug}`)
            return rating ? [{ userId: p.id, rating }] : []
        })
        map.get(e.listId)?.push(buildItem(e, title, rated.get(`${data.userId}:${e.slug}`) ?? null, ratings))
    }
    return map
}

/** Every title on the lists you're on, once; `first`'s own copies win. */
export function titlesOnYourLists(data: WatchData, first?: string): WatchItem[] {
    const byList = itemsByList(data)
    const seen = new Map<string, WatchItem>()
    const yours = data.lists.filter((l) => l.role !== null).sort((a, b) => Number(b.id === first) - Number(a.id === first))
    for (const l of yours) for (const i of byList.get(l.id) ?? []) if (!seen.has(i.slug)) seen.set(i.slug, i)
    return Array.from(seen.values())
}

/** A title's entries on lists you're on, by slug. */
export function yourEntries(data: WatchData): Map<string, WatchEntry[]> {
    const yours = new Set(data.lists.filter((l) => l.role !== null).map((l) => l.id))
    const map = new Map<string, WatchEntry[]>()
    for (const e of data.entries) {
        if (!yours.has(e.listId)) continue
        const title = data.titles[e.slug]
        map.set(e.slug, [...(map.get(e.slug) ?? []), title ? settled(e, title) : e])
    }
    return map
}

// ── Optimistic changes (the API does the same: lib/watch/lists.ts) ──

export const stateOf = ({ status, watchedOn, progress, againAt }: WatchState): WatchState =>
    ({ status, watchedOn, progress, againAt: againAt ?? null })

/** Still to watch, or seen and wanted again. */
export const onWatchlist = (s: Pick<WatchState, 'status' | 'againAt'>) => s.status !== 'watched' || !!s.againAt

/** Something watched, put back on the watchlist or taken off it. */
export const withAgain = (state: WatchState, on: boolean): WatchState =>
    ({ ...stateOf(state), againAt: on ? new Date().toISOString() : null })

export const sameState = (a: WatchState, b: WatchState) =>
    a.status === b.status && a.watchedOn === b.watchedOn && (a.againAt ?? null) === (b.againAt ?? null) &&
    a.progress?.season === b.progress?.season && a.progress?.episode === b.progress?.episode &&
    // Season keys always come out in number order, and episodes are kept sorted
    JSON.stringify(a.progress?.watched) === JSON.stringify(b.progress?.watched)

/** Watched is a fact about the title, with one date, so it goes on every list
 *  you can edit. Part of a show isn't: another list may be further along. */
export const reachesOtherLists = (state: WatchState, title: MediaTitle | undefined) =>
    state.status === 'watched' && (!title || isAllSeen({ title, progress: state.progress }))

/** Set a title's state on one list, and the others when it reaches them. */
export function withState(data: WatchData, listId: string, slug: string, state: WatchState, onlyHere = false): WatchData {
    const editable = new Set(data.lists.filter((l) => canEditTitles(l.role)).map((l) => l.id))
    const spread = !onlyHere && reachesOtherLists(state, data.titles[slug])
    return {
        ...data,
        entries: data.entries.map((e) => {
            if (e.slug !== slug || (e.listId !== listId && !(spread && editable.has(e.listId)))) return e
            // Wanting it again is each list's own
            const next = e.listId === listId ? stateOf(state) : { ...stateOf(state), againAt: e.againAt }
            return sameState(e, next) ? e : { ...e, ...next }
        }),
    }
}

export const draftId = (listId: string, slug: string) => `new:${listId}:${slug}`

/** Newer data for titles already on a list. */
export function withFreshTitles(data: WatchData, fresh: WatchData['titles']): WatchData {
    const known = Object.entries(fresh).filter(([slug]) => data.titles[slug])
    return known.length ? { ...data, titles: { ...data.titles, ...Object.fromEntries(known) } } : data
}

/** Put a title on a list, on top (or set its state, if it's there already). */
export function withTitle(data: WatchData, listId: string, title: MediaTitle, state: WatchState): WatchData {
    const slug = titleSlug(title)
    const entry: WatchEntry = { ...stateOf(state), id: draftId(listId, slug), listId, slug, createdAt: new Date().toISOString() }
    const entries = data.entries.filter((e) => e.listId !== listId || e.slug !== slug)
    const titles = { ...data.titles, [slug]: data.titles[slug] ?? title }
    return withState({ ...data, titles, entries: [entry, ...entries] }, listId, slug, state)
}

/** Set exactly which entries a title has (a failed change going back). */
export function withEntries(data: WatchData, slug: string, before: WatchEntry[]): WatchData {
    const left = new Map(before.map((e) => [e.listId, e]))
    const entries = data.entries.flatMap((e) => {
        if (e.slug !== slug) return [e]
        const old = left.get(e.listId)
        left.delete(e.listId)
        return old ? [old] : []
    })
    return { ...data, entries: [...Array.from(left.values()), ...entries] }
}

export const withoutTitle = (data: WatchData, listId: string, slug: string): WatchData => ({
    ...data,
    entries: data.entries.filter((e) => e.listId !== listId || e.slug !== slug),
})

export function withRating(data: WatchData, title: TitleRef, rating: WatchRating | null): WatchData {
    const slug = titleSlug(title)
    const others = data.ratings.filter((r) => r.userId !== data.userId || r.slug !== slug)
    return { ...data, ratings: rating ? [...others, { userId: data.userId, slug, rating }] : others }
}
