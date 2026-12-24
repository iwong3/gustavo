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

import type { ToWatchFilters, WatchedSort } from '@/lib/watch/list'
import type { MediaTitle, MediaType, WatchEntry, WatchRating } from '@/lib/watch/types'
import { type SidePagerState, sidePagerSlice } from 'components/side-pager/side-pager-store'

export type WatchSide = 'to_watch' | 'watched'

/** A title just marked watched, and how it was on each of your lists before
 *  (Undo puts them back; a list missing here is one it was just added to).
 *  `season`: only that one was finished. */
export type Asking = { slug: string; title: MediaTitle; listId: string; before: WatchEntry[]; season?: number }

type WatchedFilters = { kind: MediaType | null; rating: WatchRating | null; sort: WatchedSort }

type WatchViewStore = SidePagerState<WatchSide> & {
    toWatch: ToWatchFilters
    setToWatch: (filters: Partial<ToWatchFilters>) => void
    watched: WatchedFilters
    setWatched: (filters: Partial<WatchedFilters>) => void
    /** What's typed in the page's search field; '' = the lists show. */
    search: string
    setSearch: (search: string) => void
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
    toWatch: { kind: null, minImdb: 0, genre: null },
    watched: { kind: null, rating: null, sort: 'date' },
} satisfies Pick<WatchViewStore, 'toWatch' | 'watched'>

export const useWatchViewStore = create<WatchViewStore>((set) => ({
    ...sidePagerSlice<WatchSide>(set),
    // Switching sides mid-search means you want to see that side
    setSide: (side) => set((s) => (s.side === side ? s : { side, search: '' })),
    ...NO_FILTERS,
    setToWatch: (filters) => set((s) => ({ toWatch: { ...s.toWatch, ...filters } })),
    setWatched: (filters) => set((s) => ({ watched: { ...s.watched, ...filters } })),
    search: '',
    setSearch: (search) => set({ search }),
    onlyMine: false,
    setOnlyMine: (onlyMine) => set({ onlyMine }),
    fresh: null,
    setFresh: (fresh) => set({ fresh }),
    asking: null,
    setAsking: (asking) => set({ asking }),
    listId: null,
    openList: (listId) =>
        set((s) => (s.listId === listId ? s : { listId, ...(s.listId && { ...NO_FILTERS, search: '', onlyMine: false, fresh: null }) })),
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
