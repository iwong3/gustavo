// A page with two sides you swipe between (SidePager) and the header switch
// that shows and changes the side (SideRail). Each such page has its own
// store built from this slice — Home (Trips | Health), the Trips page
// (Trips | Ongoing) — so the page and its switch, which lives in the app
// shell's header outside the page, share one source.
//
// `side` is null until the page first decides, then lives in memory for the
// session: leaving the page and coming back keeps the side you were on.
// `progress` is where the pager is between the sides (0 = first, 1 =
// second), updated every frame of a swipe — read it with subscribe, not a
// selector. UI state only (see CLAUDE.md: Zustand is for UI).
//
// Leaf module (no component imports).

import type { StoreApi, UseBoundStore } from 'zustand'

export type SidePagerState<S extends string> = {
    side: S | null
    progress: number
    /** A finger is on the pager — the rail follows it without easing. */
    dragging: boolean
    setSide: (side: S) => void
    setProgress: (progress: number, dragging: boolean) => void
}

export type SidePagerStore<S extends string> = UseBoundStore<StoreApi<SidePagerState<S>>>

/** The pager's part of a store: `create((set) => ({ ...sidePagerSlice(set), … }))`. */
export function sidePagerSlice<S extends string>(
    set: (fn: (s: SidePagerState<S>) => Partial<SidePagerState<S>>) => void
): SidePagerState<S> {
    return {
        side: null,
        progress: 0,
        dragging: false,
        setSide: (side) => set((s) => (s.side === side ? s : { side })),
        setProgress: (progress, dragging) => set(() => ({ progress, dragging })),
    }
}
