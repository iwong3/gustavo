// Home's two pages — Trips and Health — and which one you're on. The page
// (HomePager) and the header's switch (HomeSideRail) both read it; the rail
// sits in the app shell's header, outside the page.
//
// `side` is null until Home first decides (your "Home opens on" preference),
// then lives in memory for the session: leaving Home and coming back keeps
// the page you were on; a fresh launch starts from the preference again.
// The side is in Home's URL too, so a refresh keeps it.
// The pager's side / progress come from the shared slice (side-pager-store).
//
// Leaf module (no component imports).

import { create } from 'zustand'

import { type SidePagerState, sidePagerSlice } from 'components/side-pager/side-pager-store'

/** Trips left, Health right on the pager (the tab bar's order). */
export type HomeSide = 'trips' | 'health'

type HomePagerStore = SidePagerState<HomeSide> & {
    /** Whether the Health page exists (you've used a Health feature). */
    hasHealth: boolean
    setHasHealth: (hasHealth: boolean) => void
}

export const useHomePagerStore = create<HomePagerStore>((set) => ({
    ...sidePagerSlice<HomeSide>(set),
    hasHealth: false,
    setHasHealth: (hasHealth) => set((s) => (s.hasHealth === hasHealth ? s : { hasHealth })),
}))
