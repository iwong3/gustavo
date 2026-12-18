// Fleetfall preferences that outlive a game: bot pacing, auto dice, the log
// panel, and the last setup used. Persisted per device (localStorage).
//
// Leaf module (no component imports).

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * How bot turns play out.
 * fast: no pauses · watch: short pause at each key moment · step: wait for Continue at each key moment.
 */
export type Pace = 'fast' | 'watch' | 'step'

type FleetfallSettings = {
    pace: Pace
    autoDice: boolean
    showLog: boolean
    /** Phone: the fleet dock shows the full fleet (vs the compact strip). */
    fleetDetail: boolean
    name: string
    bots: number
    set: (patch: Partial<Omit<FleetfallSettings, 'set'>>) => void
}

export const useFleetfallSettings = create<FleetfallSettings>()(
    persist(
        (set) => ({
            pace: 'watch',
            autoDice: false,
            showLog: true,
            fleetDetail: false,
            name: 'You',
            bots: 2,
            set: (patch) => set(patch),
        }),
        { name: 'fleetfall:settings' }
    )
)
