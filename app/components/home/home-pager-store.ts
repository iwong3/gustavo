// Home's two pages — Trips and Health — and which one you're on. The page
// (HomePager) and the header's switch (HomeSideRail) both read it; the rail
// sits in the app shell's header, outside the page.
//
// `side` is null until Home first decides (your "Home opens on" preference),
// then lives in memory for the session: leaving Home and coming back keeps
// the page you were on; a fresh launch starts from the preference again.
// `progress` is where the pager is between the pages (0 = Trips, 1 = Health),
// updated every frame of a swipe — read it with subscribe, not a selector.
// UI state only (see CLAUDE.md: Zustand is for UI).
//
// Leaf module (no component imports).

import { create } from 'zustand'

export type HomeSide = 'trips' | 'health'

/** Page index on the pager: Trips left, Health right (the tab bar's order). */
export const SIDE_INDEX: Record<HomeSide, 0 | 1> = { trips: 0, health: 1 }

type HomePagerStore = {
    side: HomeSide | null
    /** Whether the Health page exists (you've used a Health feature). */
    hasHealth: boolean
    progress: number
    /** A finger is on the pager — the rail follows it without easing. */
    dragging: boolean
    setSide: (side: HomeSide) => void
    setHasHealth: (hasHealth: boolean) => void
    setProgress: (progress: number, dragging: boolean) => void
}

export const useHomePagerStore = create<HomePagerStore>((set) => ({
    side: null,
    hasHealth: false,
    progress: 0,
    dragging: false,
    setSide: (side) => set((s) => (s.side === side ? s : { side })),
    setHasHealth: (hasHealth) => set((s) => (s.hasHealth === hasHealth ? s : { hasHealth })),
    setProgress: (progress, dragging) => set({ progress, dragging }),
}))
