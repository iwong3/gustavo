'use client'

/** Watch's theater look: signs with bulbs, posters under picture lamps, and
 *  a trailer on the screen of a dark theater. */
import { Box } from '@mui/material'
import type { ReactNode } from 'react'

import { cardSx, colors, watchColors } from '@/lib/colors'

import { HAIRLINE } from './watch-bits'

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
const bulb = (x: number, fill: string) => `<circle cx='${x}' cy='5' r='3.6' fill='${fill}' stroke='${colors.primaryBlack}'/>`
const BULBS = svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='10'>${bulb(9, colors.primaryYellow)}${bulb(27, colors.primaryWhite)}</svg>`
)

/** `round` fits whole bulbs to any width. */
const Bulbs = () => (
    <Box aria-hidden sx={{ height: 18, backgroundImage: BULBS, backgroundRepeat: 'round no-repeat', backgroundPosition: 'left center', backgroundSize: '36px 10px' }} />
)

/** A lit sign: its name in lights, a row of bulbs, what's on, and bulbs again
 *  to close it. */
export function Marquee({ title, color, children }: {
    title: string
    color: string
    children: ReactNode
}) {
    return (
        <Box component="section" sx={{ ...cardSx, overflow: 'hidden', backgroundColor: color }}>
            <Box
                component="h2"
                sx={{
                    margin: 0,
                    padding: '9px 8px 1px 11px',
                    textAlign: 'center',
                    fontSize: 20,
                    fontWeight: 900,
                    lineHeight: '26px',
                    letterSpacing: '3px',
                    textTransform: 'uppercase',
                    color: colors.primaryYellow,
                }}>
                {title}
            </Box>
            <Bulbs />
            {children}
            <Bulbs />
        </Box>
    )
}

const seat = (x: number, y: number, fill: string) =>
    `<path d='M${x - 18} 60V${y + 8}q0-8 8-8h20q8 0 8 8V60z' fill='${fill}' stroke='${colors.primaryBlack}'/>`
/** Two rows seen from behind, the near one between the seats of the far one. */
const SEATS = svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='42' height='48'>${seat(0, 12, watchColors.farSeat)}${seat(42, 12, watchColors.farSeat)}${seat(21, 27, watchColors.sign)}</svg>`
)

/** A screen in a dark theater, from the back rows; edge to edge at the top of
 *  a page. */
export function TheaterScreen({ children }: { children: ReactNode }) {
    return (
        <Box sx={{ margin: '-16px -16px 0', padding: '14px 24px 0', borderBottom: HAIRLINE, backgroundColor: watchColors.night }}>
            <Box sx={{ border: `2px solid ${watchColors.lamplight}` }}>{children}</Box>
            <Box aria-hidden sx={{ height: 48, marginX: '-24px', backgroundImage: SEATS, backgroundRepeat: 'repeat-x', backgroundPosition: 'center top' }} />
        </Box>
    )
}

/** A yellow frame with a lamp shining on it. */
export function LitFrame({ glow, children }: {
    /** Just added: lights up. */
    glow: boolean
    children: ReactNode
}) {
    return (
        <Box>
            <Box aria-hidden sx={{ position: 'relative', height: 13 }}>
                <svg width="100%" height="13" viewBox="0 0 100 13" preserveAspectRatio="none" style={{ display: 'block' }}>
                    <path d="M30 4L4 13H96L70 4Z" fill={watchColors.lamplight} />
                </svg>
                <Box
                    sx={{
                        position: 'absolute',
                        left: '50%',
                        top: 0,
                        width: 38,
                        height: 7,
                        marginLeft: '-19px',
                        boxSizing: 'border-box',
                        border: HAIRLINE,
                        borderRadius: '4px 4px 1px 1px',
                        backgroundColor: colors.primaryYellow,
                    }}
                />
            </Box>
            <Box
                sx={{
                    'position': 'relative',
                    'boxSizing': 'border-box',
                    'padding': '4px',
                    'border': HAIRLINE,
                    'borderRadius': '4px',
                    'backgroundColor': colors.primaryYellow,
                    'animation': glow ? 'litFrame 1.8s ease-out' : 'none',
                    '@keyframes litFrame': {
                        '0%, 40%': { boxShadow: `0 0 0 4px ${colors.primaryWhite}` },
                        '100%': { boxShadow: '0 0 0 4px transparent' },
                    },
                }}>
                {children}
            </Box>
        </Box>
    )
}
