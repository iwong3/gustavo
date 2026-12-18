// Fleetfall's one save slot, in localStorage — the whole game is a single
// serializable GameState (its RNG included), so resuming is just loading it.
// Per device by design; no DB. Leaf module (no component imports).

import type { GameState } from './engine/types'

const KEY = 'fleetfall:save'
/** Bump when GameState's shape changes; older saves are then ignored. */
export const SAVE_VERSION = 1

export interface FleetfallSave {
    v: number
    savedAt: number
    state: GameState
    /** VP of every player at the end of each turn, for the game-over chart. */
    vpHistory: number[][]
}

/** The saved game, or null (none, unreadable, or from an older version). */
export function loadSave(): FleetfallSave | null {
    try {
        const raw = localStorage.getItem(KEY)
        if (!raw) return null
        const save = JSON.parse(raw) as FleetfallSave
        if (save?.v !== SAVE_VERSION || !Array.isArray(save.state?.players)) return null
        if (save.state.phase === 'gameOver') return null
        return save
    } catch {
        return null
    }
}

export function writeSave(state: GameState, vpHistory: number[][]): void {
    try {
        const save: FleetfallSave = { v: SAVE_VERSION, savedAt: Date.now(), state, vpHistory }
        localStorage.setItem(KEY, JSON.stringify(save))
    } catch {
        // Quota or private mode — the game still plays, it just won't resume
    }
}

export function clearSave(): void {
    try {
        localStorage.removeItem(KEY)
    } catch {
        // ignore
    }
}
