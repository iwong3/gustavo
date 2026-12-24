'use client'

/** Watch's theater look: signs with bulbs, posters under picture lamps, and
 *  a trailer on the screen of a dark theater. */
import { Box } from '@mui/material'
import type { ComponentProps, ReactNode } from 'react'

import { cardSx, colors, watchColors } from '@/lib/colors'

import { HAIRLINE, plainButtonSx } from './watch-bits'

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
const bulb = (x: number, fill: string) =>
    `<circle cx='${x}' cy='10' r='9' fill='url(#g)'/><circle cx='${x}' cy='10' r='4.5' fill='${fill}' stroke='${colors.primaryBlack}'/>`
const BULBS = svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='36' height='20'><defs><radialGradient id='g'><stop offset='.45' stop-color='${colors.primaryYellow}' stop-opacity='.85'/><stop offset='1' stop-color='${colors.primaryYellow}' stop-opacity='0'/></radialGradient></defs>${bulb(9, colors.primaryYellow)}${bulb(27, colors.primaryWhite)}</svg>`
)
/** Glowing bulbs in a dark channel. `round` fits whole bulbs to any width. */
const Bulbs = ({ channel }: { channel: string }) => (
    <Box aria-hidden sx={{ height: 20, backgroundColor: channel, backgroundImage: BULBS, backgroundRepeat: 'round no-repeat', backgroundPosition: 'left center', backgroundSize: '36px 20px' }} />
)

const signNameSx = {
    margin: 0,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: 900,
    lineHeight: '26px',
    letterSpacing: '3px',
    textTransform: 'uppercase',
    color: colors.primaryYellow,
} as const

/** How far each step of the grand sign's top rises, and how wide it is. */
const STEP = 10
const PLATE_WIDTH = 236
const SHOULDER_WIDTH = 276

/** The main sign: its name on a raised plate with stepped corners, like an old
 *  movie house, and glowing bulbs. */
export function GrandMarquee({ title, color, children }: {
    title: string
    color: string
    children: ReactNode
}) {
    const centered = { position: 'absolute', left: 0, right: 0, marginX: 'auto', boxSizing: 'border-box' } as const
    const stepSx = { ...centered, ...cardSx, height: STEP * 2, borderRadius: '4px 4px 0 0', backgroundColor: color } as const
    // Hides the edge of the step below, where the one above stands on it
    const seamSx = { ...centered, height: '1px', backgroundColor: color } as const
    return (
        <Box component="section" sx={{ position: 'relative', paddingTop: `${STEP * 2}px` }}>
            <Box component="h2" sx={{ ...signNameSx, position: 'absolute', zIndex: 1, top: 9, left: 3, right: 0 }}>{title}</Box>
            {/* Each step covers the shadow of the one above it */}
            <Box aria-hidden sx={{ ...stepSx, top: 0, width: PLATE_WIDTH }} />
            <Box aria-hidden sx={{ ...stepSx, top: STEP, width: SHOULDER_WIDTH }} />
            <Box sx={{ ...cardSx, position: 'relative', overflow: 'hidden', backgroundColor: color }}>
                <Box sx={{ height: 22, borderBottom: HAIRLINE }} />
                <Bulbs channel={watchColors.farSeat} />
                {children}
                <Bulbs channel={watchColors.farSeat} />
            </Box>
            <Box aria-hidden sx={{ ...seamSx, top: STEP, width: PLATE_WIDTH - 2 }} />
            <Box aria-hidden sx={{ ...seamSx, top: STEP * 2, width: SHOULDER_WIDTH - 2 }} />
        </Box>
    )
}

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
                sx={{ ...signNameSx, padding: '9px 8px 7px 11px' }}>
                {title}
            </Box>
            <Bulbs channel={colors.primaryBlack} />
            {children}
            <Bulbs channel={colors.primaryBlack} />
        </Box>
    )
}

/** A choice lettered on a sign: lit with a bulb under it while it's on. */
export function LitWord({ on, big, onClick, children }: {
    on: boolean
    /** The main choice; the rest are smaller. */
    big?: boolean
    /** Missing = just the lettering (loading). */
    onClick?: ComponentProps<'button'>['onClick']
    children: ReactNode
}) {
    return (
        <Box
            component="button"
            type="button"
            aria-pressed={on}
            disabled={!onClick}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                'position': 'relative',
                'flexShrink': 0,
                'height': big ? 42 : 40,
                'paddingX': big ? '13px' : '10px',
                'display': 'flex',
                'alignItems': 'center',
                'gap': '5px',
                'fontSize': big ? 15 : 14,
                'fontWeight': big ? 900 : 700,
                'whiteSpace': 'nowrap',
                ...(big && { letterSpacing: '1.5px', textTransform: 'uppercase' }),
                'color': on ? colors.primaryYellow : watchColors.unlit,
                'transition': 'color 0.15s, transform 0.1s',
                '&:active': { transform: 'scale(0.94)', color: colors.primaryYellow },
                '&:disabled': { cursor: 'default' },
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    left: '50%',
                    bottom: 3,
                    width: 6,
                    height: 6,
                    marginLeft: '-3px',
                    borderRadius: '50%',
                    backgroundColor: colors.primaryYellow,
                    boxShadow: `0 0 7px 1px rgb(${watchColors.lampRay} / 0.8)`,
                    opacity: on ? 1 : 0,
                    transition: 'opacity 0.15s',
                },
            }}>
            {children}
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

const ray = (alpha: number) => `rgb(${watchColors.lampRay} / ${alpha})`
/** Brightest under the lamp, fading down, with the bottom a little in shade.
 *  Plain gradients: blend modes and blurs are slow on a wall of posters. */
const POOL = [
    `radial-gradient(75% 62% at 50% -4%, ${ray(0.85)}, ${ray(0.35)} 45%, ${ray(0)})`,
    'radial-gradient(120% 85% at 50% 0, rgb(9 4 1 / 0) 50%, rgb(9 4 1 / 0.3))',
].join(', ')

/** A yellow frame with a lamp shining down on what's in it. */
export function LitFrame({ glow, corner, children }: {
    /** Just added: lights up. */
    glow: boolean
    /** In the bottom right corner, over the light. */
    corner?: ReactNode
    children: ReactNode
}) {
    return (
        <Box>
            <Box aria-hidden sx={{ position: 'relative', height: 13 }}>
                <Box
                    sx={{
                        position: 'absolute',
                        inset: '4px 0 0',
                        clipPath: 'polygon(30% 0, 70% 0, 96% 100%, 4% 100%)',
                        background: `linear-gradient(${ray(0.95)}, ${ray(0.55)})`,
                    }}
                />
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
                <Box aria-hidden sx={{ position: 'absolute', inset: '4px', borderRadius: '3px', background: POOL, pointerEvents: 'none' }} />
                {corner && <Box sx={{ position: 'absolute', right: 8, bottom: 8 }}>{corner}</Box>}
            </Box>
        </Box>
    )
}
