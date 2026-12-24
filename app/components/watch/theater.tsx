'use client'

/** The trailer's theater: a stepped card like the signs' tops, its brass lines
 *  running all the way round the screen and three curved rows of seats. */
import { Box } from '@mui/material'
import { type ReactNode, useId } from 'react'

import { colors, watchColors } from '@/lib/colors'

import { INLAYS, outline, SHADE, SHOULDER, type Step } from './sign-top'

const STEPS: Step[] = [[60, 0.5], [80, 7.5], [100, 14.5], [SHOULDER, 21.5]]
const SHOULDER_Y = 21.5
/** The side lines run past the bottom, where the corners cover them. */
const PAST = 1000
const WALL_END = '#15100d'
const BRASS_END = '#9a6524'
/** Where the thin line's inside edge is, and the seats stop. */
const INSIDE = 8

const at = (n: number) => +n.toFixed(2)

// ── The brass fan over the screen ─────────────────────────────────────────────
const FAN_R = 21
const FAN = [-75, -50, -25, 0, 25, 50, 75]
    .map((angle) => {
        const [x, y] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)]
        return `M${at(5 * x)} ${at(-5 * y)}L${at(FAN_R * x)} ${at(-FAN_R * y)}`
    })
    .join('') + `M${-FAN_R - 2.5} 0A${FAN_R + 2.5} ${FAN_R + 2.5} 0 0 1 ${FAN_R + 2.5} 0z`

// ── The seats ─────────────────────────────────────────────────────────────────
const SEATS_WIDTH = 480
const SEATS_HEIGHT = 59

/** A shell-backed seat from behind, its top at 0: velvet ribs fanning up to a
 *  brass edge. `half` = half its width. */
function shell(half: number, ribs: number, fill: string, light: number) {
    const rise = 0.75 * half
    const rim = half - 2.2
    const lines = Array.from({ length: ribs }, (_, i) => {
        const x = -half + (2 * half * (i + 1)) / (ribs + 1)
        return `M${at(x * 0.22)} ${at(half * 2.1)}L${at(x)} ${at(rise * (1 - Math.sqrt(1 - (x / half) ** 2)) + 1.5)}`
    }).join('')
    return (
        `<path d='M${-half} 80V${at(rise)}A${half} ${at(rise)} 0 0 1 ${half} ${at(rise)}V80z' fill='url(#${fill})' stroke='${colors.primaryBlack}'/>` +
        `<path d='${lines}' stroke='#260503' stroke-opacity='${at(light * 0.8)}'/>` +
        `<path d='M${at(-rim)} ${at(0.75 * rim + 2.2)}A${at(rim)} ${at(0.75 * rim)} 0 0 1 ${at(rim)} ${at(0.75 * rim + 2.2)}' fill='none' stroke='url(#rim)' stroke-width='.95' stroke-opacity='${light}'/>`
    )
}

/** A row bending up at its ends, around the screen. `between`: its seats fall
 *  between those of the row behind. */
function row(id: string, seat: string, top: number, gap: number, bend: number, between = false) {
    const places: string[] = []
    for (let i = -10; i <= 10; i++) {
        const x = (i + (between ? 0.5 : 0)) * gap
        if (Math.abs(x) > SEATS_WIDTH / 2) continue
        places.push(`<use href='#${id}' transform='translate(${at(SEATS_WIDTH / 2 + x)} ${at(top - (bend * x * x) / 1000)}) rotate(${at(-bend * x * 0.05)})'/>`)
    }
    return `<defs><g id='${id}'>${seat}</g></defs>${places.join('')}`
}

const down = (id: string, stops: [number, string][]) =>
    `<linearGradient id='${id}' x2='0' y2='1'>${stops.map(([o, c]) => `<stop offset='${o}' stop-color='${c}'/>`).join('')}</linearGradient>`

/** One picture, so the browser draws it once. Small seats in front, larger
 *  toward you, in the light off the screen. */
const SEATS = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${SEATS_WIDTH}' height='${SEATS_HEIGHT}'><defs>` +
        down('near', [[0, '#a8362a'], [0.35, '#7d1a12'], [1, '#4e0c07']]) +
        down('far', [[0, '#6e1a12'], [0.5, '#4a0d08'], [1, '#2e0704']]) +
        down('rim', [[0, '#ffe2a6'], [1, '#c98f3f']]) +
        `<linearGradient id='light' x2='0' y2='1'><stop stop-color='#ffd68a' stop-opacity='.16'/><stop offset='1' stop-color='#ffd68a' stop-opacity='0'/></linearGradient></defs>` +
        `<path d='M0 0H${SEATS_WIDTH}V41H0z' fill='url(#light)'/>` +
        row('a', shell(12.5, 3, 'far', 0.4), 13, 26, 0.26) +
        row('b', shell(16.5, 5, 'far', 0.6), 24, 34.5, 0.34, true) +
        row('c', shell(22, 5, 'near', 0.8), 38, 46, 0.42) +
        `</svg>`
)}")`

// ── The card ──────────────────────────────────────────────────────────────────

/** The wall and its brass lines, any size: only the straight parts stretch. */
function Frame() {
    const uid = useId().replace(/[^\w-]/g, '')
    const wall = `url(#${uid}-wall)`
    const brass = `url(#${uid}-brass)`
    const line = (d: string, width: number, stroke = brass) => (
        <g key={d} fill="none" strokeWidth={width}>
            <path d={d} transform="translate(0 1)" stroke={SHADE} strokeOpacity=".75" />
            <path d={d} stroke={stroke} />
        </g>
    )
    // The left side's; the right's are its mirror
    const side = (
        <>
            <rect y={SHOULDER_Y + 0.5} width="14" height={PAST} fill={wall} />
            {INLAYS.map(([inset, width]) => line(`M${inset} ${PAST}V${SHOULDER_Y + inset}H14`, width))}
            <path d={`M.5 ${PAST}V${SHOULDER_Y - 0.5}`} stroke={colors.primaryBlack} />
        </>
    )
    const corner = (
        <>
            <rect y="-14" width="14" height="14" fill={WALL_END} />
            {/* From a little above, so no seam shows */}
            {INLAYS.map(([inset, width]) => line(`M${inset} -16V${-inset - 0.5}H14`, width, BRASS_END))}
            <path d="M.5 -16V-.5H14" fill="none" stroke={colors.primaryBlack} />
        </>
    )
    return (
        <Box aria-hidden sx={{ position: 'absolute', inset: 0 }}>
            {/* The shadow; the steps draw their own */}
            <Box sx={{ position: 'absolute', top: SHOULDER_Y + 2, left: 2, right: -2, bottom: -2, backgroundColor: colors.primaryBlack }} />
            <svg width="100%" height="100%" style={{ position: 'absolute', display: 'block', overflow: 'hidden' }}>
                <defs>
                    <linearGradient id={`${uid}-wall`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="220">
                        <stop stopColor="#38302a" />
                        <stop offset=".5" stopColor="#231d19" />
                        <stop offset="1" stopColor={WALL_END} />
                    </linearGradient>
                    <linearGradient id={`${uid}-brass`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="0" y2="250">
                        <stop stopColor="#fff0c4" />
                        <stop offset=".2" stopColor="#e3b560" />
                        <stop offset=".5" stopColor="#a87229" />
                        <stop offset=".75" stopColor="#e9bd68" />
                        <stop offset="1" stopColor={BRASS_END} />
                    </linearGradient>
                </defs>
                <svg x="50%" overflow="visible">
                    <path d={outline(STEPS, PAST)} transform="translate(2 2)" fill={colors.primaryBlack} />
                    <path d={outline(STEPS, PAST)} fill={wall} stroke={colors.primaryBlack} />
                    {INLAYS.map(([inset, width]) => line(outline(STEPS, PAST, inset), width))}
                    <g transform="translate(0 38)">{line(FAN, 1.2)}</g>
                </svg>
                {side}
                <svg x="100%" overflow="visible"><g transform="scale(-1 1)">{side}</g></svg>
                <svg y="100%" overflow="visible">
                    <rect y="-14" width="100%" height="14" fill={WALL_END} />
                    {INLAYS.map(([inset, width]) => (
                        <rect key={inset} y={-inset - 0.5 - width / 2} width="100%" height={width} fill={BRASS_END} />
                    ))}
                    <rect y="-1" width="100%" height="1" fill={colors.primaryBlack} />
                    {corner}
                    <svg x="100%" overflow="visible"><g transform="scale(-1 1)">{corner}</g></svg>
                </svg>
            </svg>
        </Box>
    )
}

/** What's playing, on the screen. */
export function TheaterScreen({ children }: { children: ReactNode }) {
    return (
        <Box sx={{ position: 'relative', padding: `45px 0 ${INSIDE}px` }}>
            <Frame />
            <Box sx={{ position: 'relative', marginX: '19px', border: `2px solid ${watchColors.lamplight}` }}>{children}</Box>
            <Box
                aria-hidden
                sx={{ position: 'relative', height: SEATS_HEIGHT, marginX: `${INSIDE}px`, background: `${SEATS} center top no-repeat` }}
            />
        </Box>
    )
}
