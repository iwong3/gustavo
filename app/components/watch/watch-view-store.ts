// Watch's UI state: which side you're on (Watchlist | Watched — the page's
// SidePager and the header's WatchSideRail both read it), each side's
// filters, the search text, and the title being asked about after it's
// marked watched. In memory, so opening a title and coming back keeps it;
// the side, filters and search are in the URL too (watch-url-view.ts).
// Going anywhere else puts the side back to Watchlist (useResetWatchSide).
//
// Leaf module (no component imports).

import { useEffect } from 'react'
import { create } from 'zustand'

import { type SortDir, sortStart, type ToWatchPicks, type ToWatchSort, type WatchedPicks, type WatchedSort } from '@/lib/watch/list'
import type { MediaTitle, MediaType, WatchEntry } from '@/lib/watch/types'
import { type SidePagerState, sidePagerSlice } from 'components/side-pager/side-pager-store'

export type WatchSide = 'to_watch' | 'watched'

/** A title just marked watched, and how it was on each of your lists before
 *  (Undo puts them back).
 *  `season`: only that one was finished. */
export type Asking = { slug: string; title: MediaTitle; before: WatchEntry[]; season?: number }

type ToWatchFilters = ToWatchPicks & { sort: ToWatchSort; dir: SortDir }
/** `kind`: null until one's picked (`watchedKind`). */
type WatchedFilters = Omit<WatchedPicks, 'kind'> & { kind: MediaType | null; sort: WatchedSort; dir: SortDir }

type WatchViewStore = SidePagerState<WatchSide> & {
    toWatch: ToWatchFilters
    setToWatch: (filters: Partial<ToWatchFilters>) => void
    watched: WatchedFilters
    setWatched: (filters: Partial<WatchedFilters>) => void
    /** Picking the one it's sorted by flips its direction. */
    pickToWatchSort: (sort: ToWatchSort) => void
    pickWatchedSort: (sort: WatchedSort) => void
    /** No filters, and the usual order. Watched stays on movies or TV. */
    resetToWatch: () => void
    resetWatched: () => void
    /** The side's filter/sort menu is up, in its place. */
    refining: boolean
    setRefining: (refining: boolean) => void
    /** What's typed in the page's search field; '' = the lists show. */
    search: string
    setSearch: (search: string) => void
    /** A search left by switching sides: its results stay up until they've slid away. */
    leaving: { side: WatchSide; search: string } | null
    endLeaving: () => void
    /** Search only your lists, not everything there is. */
    onlyMine: boolean
    setOnlyMine: (onlyMine: boolean) => void
    /** Just added: its row lights up for a moment. */
    fresh: string | null
    setFresh: (slug: string | null) => void
    asking: Asking | null
    setAsking: (asking: Asking | null) => void
    /** The list on screen last. Opening another starts it afresh. */
    listId: string | null
    openList: (listId: string) => void
}

const NO_FILTERS = {
    toWatch: { kinds: [], genres: [], services: [], sort: 'added', dir: 'desc' },
    watched: { kind: null, ratings: [], sort: 'date', dir: 'desc' },
} satisfies Pick<WatchViewStore, 'toWatch' | 'watched'>

/** What picking `sort` does to the way it's sorted now. */
const picked = <S extends ToWatchSort | WatchedSort>(now: { sort: S; dir: SortDir }, sort: S) => ({
    sort,
    dir: sort !== now.sort ? sortStart(sort) : now.dir === 'asc' ? ('desc' as const) : ('asc' as const),
})

export const useWatchViewStore = create<WatchViewStore>((set) => ({
    ...sidePagerSlice<WatchSide>(set),
    // Switching sides mid-search means you want to see that side
    setSide: (side) => set((s) => {
        const from = s.side ?? 'to_watch'
        if (s.side === side) return s
        return { side, search: '', refining: false, leaving: s.search.trim() && from !== side ? { side: from, search: s.search } : null }
    }),
    ...NO_FILTERS,
    setToWatch: (filters) => set((s) => ({ toWatch: { ...s.toWatch, ...filters } })),
    setWatched: (filters) => set((s) => ({ watched: { ...s.watched, ...filters } })),
    pickToWatchSort: (sort) => set((s) => ({ toWatch: { ...s.toWatch, ...picked(s.toWatch, sort) } })),
    pickWatchedSort: (sort) => set((s) => ({ watched: { ...s.watched, ...picked(s.watched, sort) } })),
    resetToWatch: () => set({ toWatch: NO_FILTERS.toWatch }),
    resetWatched: () => set((s) => ({ watched: { ...NO_FILTERS.watched, kind: s.watched.kind } })),
    refining: false,
    setRefining: (refining) => set({ refining }),
    search: '',
    // Results take the menu's place too
    setSearch: (search) => set(search.trim() ? { search, refining: false } : { search }),
    leaving: null,
    endLeaving: () => set({ leaving: null }),
    onlyMine: false,
    setOnlyMine: (onlyMine) => set({ onlyMine }),
    fresh: null,
    setFresh: (fresh) => set({ fresh }),
    asking: null,
    setAsking: (asking) => set({ asking }),
    listId: null,
    openList: (listId) =>
        set((s) => (s.listId === listId ? s : { listId, ...(s.listId && { ...NO_FILTERS, search: '', onlyMine: false, fresh: null, refining: false }) })),
}))

/** A list, or a title opened from one: where the side you're on is kept. */
const KEEPS_SIDE = /^\/gustavo\/watch(?:\/lists\/\d+|\/(?:movie|tv)-\d+)?$/

/** Lists always open on Watchlist. Runs in the app shell, which sees every
 *  page change, so leaving from a title's page counts too. */
export function useResetWatchSide(pathname: string) {
    const keep = KEEPS_SIDE.test(pathname)
    useEffect(() => {
        if (!keep) useWatchViewStore.setState({ side: null, progress: 0, dragging: false })
    }, [keep])
}

/** How many filters are on for a side, and one more when it's sorted another way. */
export const useRefineCount = (side: WatchSide) =>
    useWatchViewStore(({ toWatch, watched }) => {
        const { sort, dir } = side === 'watched' ? watched : toWatch
        const picks = side === 'watched' ? [watched.ratings] : [toWatch.kinds, toWatch.genres, toWatch.services]
        const usual = NO_FILTERS[side === 'watched' ? 'watched' : 'toWatch']
        return picks.reduce((n, p) => n + p.length, 0) + (sort === usual.sort && dir === usual.dir ? 0 : 1)
    })
