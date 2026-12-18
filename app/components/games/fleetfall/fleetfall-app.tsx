'use client'

import './fleetfall.css'

import { Exo_2, Orbitron } from 'next/font/google'
import { useState } from 'react'
import { createPortal } from 'react-dom'

import { createGame } from '@/lib/games/fleetfall/engine/engine'
import type { GameState } from '@/lib/games/fleetfall/engine/types'
import { loadSave, writeSave } from '@/lib/games/fleetfall/save'
import { useExitTo } from 'hooks/use-exit-to'

import { Game } from './Game'
import { useFleetfallSettings } from './settings-store'

// Self-hosted at build time (no runtime Google request), exposed as CSS
// variables that fleetfall.css reads.
const exo = Exo_2({ subsets: ['latin'], weight: ['400', '600', '700'], variable: '--ff-exo', display: 'swap' })
const orbitron = Orbitron({ subsets: ['latin'], weight: ['600', '800'], variable: '--ff-orbitron', display: 'swap' })

const BOT_NAMES = ['Cmdr. Valor', 'Z-4045', 'Cmdr. Chen', 'Adm. Okafor']
const GAMES_HREF = '/gustavo/games'

type View =
    | { kind: 'setup' }
    | { kind: 'game'; id: number; initial: GameState; vpHistory?: number[][] }

let gameSeq = 0

/**
 * Fleetfall, full screen: a dark layer portaled to <body> over the Gustavo
 * shell (the game is its own world — no header or tab bar). Opens straight
 * into the saved game when there is one, unless `startNew`.
 */
export function FleetfallApp({ startNew, onExit }: { startNew: boolean; /** Gallery override for leaving */ onExit?: () => void }) {
    const exitTo = useExitTo()
    const [view, setView] = useState<View>(() => {
        const save = startNew ? null : loadSave()
        return save
            ? { kind: 'game', id: ++gameSeq, initial: save.state, vpHistory: save.vpHistory }
            : { kind: 'setup' }
    })
    const leave = onExit ?? (() => exitTo(GAMES_HREF))

    if (typeof document === 'undefined') return null
    return createPortal(
        <div className={`ff-root ${exo.variable} ${orbitron.variable}`}>
            {view.kind === 'game' ? (
                <Game
                    key={view.id}
                    initial={view.initial}
                    initialVpHistory={view.vpHistory}
                    onQuit={leave}
                    onNewGame={() => setView({ kind: 'setup' })}
                />
            ) : (
                <Setup
                    onBack={leave}
                    onStart={(game) => {
                        writeSave(game, [game.players.map((p) => p.vp)])
                        // A reload now resumes this game rather than reopening setup
                        window.history.replaceState(null, '', window.location.pathname)
                        setView({ kind: 'game', id: ++gameSeq, initial: game })
                    }}
                />
            )}
        </div>,
        document.body
    )
}

function Setup({ onBack, onStart }: { onBack: () => void; onStart: (game: GameState) => void }) {
    const name = useFleetfallSettings((s) => s.name)
    const bots = useFleetfallSettings((s) => s.bots)
    const set = useFleetfallSettings((s) => s.set)
    const [seed, setSeed] = useState('')
    const [saved] = useState(() => loadSave())

    const start = () => {
        const players = [
            { name: name || 'You', bot: false },
            ...BOT_NAMES.slice(0, bots).map((n) => ({ name: n, bot: true })),
        ]
        onStart(createGame({ players, seed: seed ? Number(seed) : undefined }))
    }

    return (
        <div className="setup">
            <button className="secondary setup-back" onClick={onBack}>
                ← Games
            </button>
            <h1>Fleetfall</h1>
            <p className="muted">Build a fleet, roll the dice, race to 40 VP.</p>
            <label>
                Your name <input value={name} onChange={(e) => set({ name: e.target.value })} />
            </label>
            <label>
                Opponents{' '}
                <select value={bots} onChange={(e) => set({ bots: Number(e.target.value) })}>
                    {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                            {n} bot{n > 1 ? 's' : ''} ({n + 1} players)
                        </option>
                    ))}
                </select>
            </label>
            <label>
                Seed (optional){' '}
                <input
                    value={seed}
                    inputMode="numeric"
                    onChange={(e) => setSeed(e.target.value.replace(/\D/g, ''))}
                    placeholder="random"
                />
            </label>
            {saved && (
                <p className="warn setup-resume">
                    Starting replaces your saved game (round {saved.state.round}).
                </p>
            )}
            <button onClick={start}>Start game</button>
        </div>
    )
}
