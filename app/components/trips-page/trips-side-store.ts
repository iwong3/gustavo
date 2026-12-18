// The Trips page's two sides — Trips (dated trips: now, upcoming, past) and
// Ongoing (no end date, e.g. a local eats log) — and which one you're on.
// The page (SidePager) and the header's switch (TripsSideRail) both read it.
// Starts on Trips; the side then lives in memory for the session, so coming
// back to the page lands where you were.
//
// Leaf module (no component imports).

import { create } from 'zustand'

import { type SidePagerState, sidePagerSlice } from 'components/side-pager/side-pager-store'

/** Trips left, Ongoing right on the pager. */
export type TripsSide = 'trips' | 'ongoing'

type TripsSideStore = SidePagerState<TripsSide> & {
    /** Whether there are ongoing trips to show — no Ongoing side otherwise. */
    hasOngoing: boolean
    setHasOngoing: (hasOngoing: boolean) => void
}

export const useTripsSideStore = create<TripsSideStore>((set) => ({
    ...sidePagerSlice<TripsSide>(set),
    hasOngoing: false,
    setHasOngoing: (hasOngoing) => set((s) => (s.hasOngoing === hasOngoing ? s : { hasOngoing })),
}))
