// Watch's UI state: which side you're on (To watch | Watched — the page's
// SidePager and the header's WatchSideRail both read it), each side's
// filters, the search text, and the title being asked about after it's
// marked watched. In memory, so opening a title and coming back keeps it.
//
// Leaf module (no component imports).

import { create } from 'zustand'

import type { ToWatchFilters } from '@/lib/watch/list'
import type { MediaType, WatchItem, WatchRating } from '@/lib/watch/types'
import { type SidePagerState, sidePagerSlice } from 'components/side-pager/side-pager-store'

export type WatchSide = 'to_watch' | 'watched'

type WatchedFilters = { kind: MediaType | null; rating: WatchRating | null }

type WatchViewStore = SidePagerState<WatchSide> & {
    toWatch: ToWatchFilters
    setToWatch: (filters: Partial<ToWatchFilters>) => void
    watched: WatchedFilters
    setWatched: (filters: Partial<WatchedFilters>) => void
    /** What's typed in the page's search field; '' = the lists show. */
    search: string
    setSearch: (search: string) => void
    /** Just added: its row lights up for a moment. */
    fresh: string | null
    setFresh: (slug: string | null) => void
    /** Just marked watched: the item as it was before, so Undo can restore it
     *  (id '' = it wasn't on the list at all). */
    asking: WatchItem | null
    setAsking: (item: WatchItem | null) => void
}

export const useWatchViewStore = create<WatchViewStore>((set) => ({
    ...sidePagerSlice<WatchSide>(set),
    toWatch: { kind: null, minImdb: 0, genre: null },
    setToWatch: (filters) => set((s) => ({ toWatch: { ...s.toWatch, ...filters } })),
    watched: { kind: null, rating: null },
    setWatched: (filters) => set((s) => ({ watched: { ...s.watched, ...filters } })),
    search: '',
    setSearch: (search) => set({ search }),
    fresh: null,
    setFresh: (fresh) => set({ fresh }),
    asking: null,
    setAsking: (asking) => set({ asking }),
}))
