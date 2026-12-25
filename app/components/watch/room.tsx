'use client'

/** The theater Watch's pages are in: dark walls with a faint fan pattern and
 *  two spotlights crossing behind the signs. One still layer behind the whole
 *  app shell, so the lights go down once on the way in, not on every page. */
import { Box } from '@mui/material'
import { useEffect } from 'react'

import { watchColors } from '@/lib/colors'

type Level = {
    /** The walls, at the top of the screen and further down. */
    top: string
    foot: string
    /** How much the fans and the beams show, 0 to 1. */
    fans: number
    beams: number
}

/** How dark it can be. */
const LEVELS = {
    low: { top: '#5c2b20', foot: '#43201a', fans: 0.13, beams: 0.6 },
    down: { top: '#2a1a15', foot: '#170e0b', fans: 0.085, beams: 0.72 },
} satisfies Record<string, Level>

/** The one in use: the only thing to change to try the other. */
export const ROOM: Level = LEVELS.low

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

const FANS = svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><g fill="none" stroke="#e9bd68" opacity="${ROOM.fans}">${[[24, 48], [0, 24], [48, 24], [24, 0]]
        .flatMap(([x, y]) => [23, 16, 9].map((r) => `<path d="M${x - r} ${y}a${r} ${r} 0 0 1 ${2 * r} 0"/>`))
        .join('')}</g></svg>`
)
const BEAMS = svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 375 520"><linearGradient id="g" x2="0" y2="1"><stop stop-color="#ffc566" stop-opacity=".68"/><stop offset=".4" stop-color="#ffb347" stop-opacity=".34"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></linearGradient><filter id="s" x="-30%" y="-10%" width="160%" height="120%"><feGaussianBlur stdDeviation="3"/></filter><g filter="url(#s)" fill="url(#g)" opacity="${ROOM.beams}"><path d="M14-30H52L330 520H130z"/><path d="M361-30H323L45 520H245z"/></g></svg>`
)

/** The beams cross over the page's column, beside the iPhone Duo's strip too. */
const COLUMN_MIDDLE = 'calc(50% + (var(--safe-left) - var(--safe-right)) / 2)'

/** The room, for something whose top edge is `top` px down the screen. */
export const roomBackground = (top = 0) =>
    [
        `${BEAMS} ${COLUMN_MIDDLE} ${-top}px / min(100%, 560px) auto no-repeat`,
        `${FANS} center ${-top}px`,
        `linear-gradient(${ROOM.top} ${-top}px, ${ROOM.foot} ${620 - top}px)`,
    ].join(', ')

/** Text straight on the walls; what's on a ticket or a button stays black. */
export const onWallsSx = {
    'color': watchColors.wallText,
    '--watch-ink': watchColors.wallText,
    '--watch-soft': watchColors.wallSoft,
} as const

const FADE_MS = 450

export function Room({ on }: { on: boolean }) {
    // The page itself too: phones take their bars' colour from it
    useEffect(() => {
        if (!on) return
        const { documentElement: html, body } = document
        const meta = document.querySelector('meta[name="theme-color"]')
        const was = meta?.getAttribute('content')
        html.style.backgroundColor = body.style.backgroundColor = ROOM.top
        meta?.setAttribute('content', ROOM.top)
        return () => {
            html.style.backgroundColor = body.style.backgroundColor = ''
            if (was) meta?.setAttribute('content', was)
        }
    }, [on])
    return (
        <Box
            aria-hidden
            style={{ opacity: on ? 1 : 0, visibility: on ? 'visible' : 'hidden' }}
            sx={{
                'position': 'fixed',
                'inset': 0,
                // Over the status bar's strip, under everything else
                'zIndex': 1,
                'pointerEvents': 'none',
                'background': roomBackground(),
                // Leaving, the next page is already over it
                'transition': on ? `opacity ${FADE_MS}ms ease-out` : 'none',
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}
        />
    )
}
