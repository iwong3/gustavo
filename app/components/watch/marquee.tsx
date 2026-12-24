'use client'

/** Watch's theater look: signs with bulbs, posters under picture lamps, and
 *  a trailer on the screen of a dark theater. */
import { Box } from '@mui/material'
import type { ComponentProps, ReactNode } from 'react'

import { limelight } from '@/fonts/watch'
import { colors, watchColors } from '@/lib/colors'

import { SIGN_TOPS, SignTop, type SignKind } from './sign-top'
import { HAIRLINE, plainButtonSx } from './watch-bits'

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`

const BULB_GAP = 17
/** How far a bulb's light reaches past its row, onto what's above and below. */
const SPILL = 22
const BULB_TILE = 20 + SPILL * 2
// Neighbours' light reaches into each tile, so it runs on without seams
const halos = [-2, -1, 0, 1, 2].map((n) => `<circle cx='${(n + 0.5) * BULB_GAP}' cy='${BULB_TILE / 2}' r='30' fill='url(#h)'/>`).join('')
const BULBS = svgUrl(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${BULB_GAP}' height='${BULB_TILE}'><defs><radialGradient id='h'><stop stop-color='#ffc46b' stop-opacity='.6'/><stop offset='.25' stop-color='#ffb450' stop-opacity='.26'/><stop offset='.55' stop-color='#ffa63c' stop-opacity='.08'/><stop offset='1' stop-color='#ffa63c' stop-opacity='0'/></radialGradient><radialGradient id='b'><stop offset='.35' stop-color='#fff'/><stop offset='.7' stop-color='#ffeec8'/><stop offset='1' stop-color='#ffc56a'/></radialGradient></defs><g opacity='.42'>${halos}</g><circle cx='${BULB_GAP / 2}' cy='${BULB_TILE / 2}' r='3' fill='url(#b)'/></svg>`
)
/** A row of small hot bulbs. `round` fits whole bulbs to any width. */
const Bulbs = ({ last }: { last?: boolean }) => (
    <Box aria-hidden sx={{ position: 'relative', zIndex: 1, height: 20, pointerEvents: 'none' }}>
        <Box
            sx={{
                position: 'absolute',
                inset: `-${SPILL}px 0`,
                background: `${BULBS} left center / ${BULB_GAP}px ${BULB_TILE}px round no-repeat`,
                // Its light stops at the sign's own bottom edge
                ...(last && { clipPath: `inset(0 0 ${SPILL}px round 0 0 9px 9px)` }),
            }}
        />
    </Box>
)

/** A theater sign: its name in lights under a stepped brass top, a row of
 *  bulbs, what's on, and bulbs again to close it. */
export function Marquee({ title, kind, children }: {
    title: string
    /** `grand` = the main one, red; `low` = black. */
    kind: SignKind
    children: ReactNode
}) {
    const { height, nameTop, to } = SIGN_TOPS[kind]
    return (
        <Box component="section" sx={{ position: 'relative', isolation: 'isolate', paddingTop: `${height - 1}px` }}>
            <Box
                component="h2"
                sx={{
                    position: 'absolute',
                    zIndex: 2,
                    top: nameTop,
                    left: 0,
                    right: 0,
                    margin: 0,
                    textAlign: 'center',
                    fontFamily: limelight.style.fontFamily,
                    fontSize: 21,
                    fontWeight: 400,
                    lineHeight: '26px',
                    letterSpacing: '1.5px',
                    // Evens out the space after the last letter
                    textIndent: '1.5px',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                    color: watchColors.signName,
                    textShadow: '0 1px 0 #6b3a10, 0 0 12px rgb(255 180 80 / 0.5), 0 0 26px rgb(255 160 60 / 0.28)',
                }}>
                {title}
            </Box>
            <SignTop kind={kind} />
            <Box
                sx={{
                    position: 'relative',
                    border: HAIRLINE,
                    borderTop: 'none',
                    borderRadius: '0 0 10px 10px',
                    boxShadow: `2px 2px 0 ${colors.primaryBlack}`,
                    backgroundColor: to,
                }}>
                <Bulbs />
                {children}
                <Bulbs last />
            </Box>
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
                    backgroundColor: '#fff3d2',
                    boxShadow: '0 0 6px 2px rgb(255 190 100 / 0.7)',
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
/** A soft cone from the lamp down the cover. Plain gradients: blend modes and
 *  blurs are slow on a wall of posters. */
const BEAM = `radial-gradient(42% 100% at 50% 0, ${ray(0.62)}, ${ray(0.24)} 42%, ${ray(0)})`

/** Corners cut in two square steps of `n` / 2, or one of `n`. */
const notched = (n: number, twice = false) => {
    const h = n / 2
    const corner: [number, number][] = twice ? [[0, n], [h, n], [h, h], [n, h], [n, 0]] : [[0, n], [n, n], [n, 0]]
    const at = (v: number, far: boolean) => (far ? `calc(100% - ${v}px)` : `${v}px`)
    const points = (right: boolean, bottom: boolean) => corner.map(([x, y]) => `${at(x, right)} ${at(y, bottom)}`)
    return `polygon(${[
        ...points(false, false),
        ...points(true, false).reverse(),
        ...points(true, true),
        ...points(false, true).reverse(),
    ].join(', ')})`
}
const FRAME = notched(7, true)
const COVER = notched(4)

const LAMP = svgUrl(
    "<svg xmlns='http://www.w3.org/2000/svg' width='44' height='11'><linearGradient id='l' gradientUnits='userSpaceOnUse' x1='0' x2='0' y1='0' y2='11'><stop stop-color='#fff0c4'/><stop offset='.5' stop-color='#e3b560'/><stop offset='1' stop-color='#a8742c'/></linearGradient><path d='M17 0h10v2.5H17zM11 3.3h22V6H11zM4 6.8h36l-2.5 3.7h-31z' fill='url(#l)'/></svg>"
)

/** A notched brass frame with a lamp shining down on what's in it. */
export function LitFrame({ glow, corner, children }: {
    /** Just added: lights up. */
    glow: boolean
    /** In the bottom right corner, over the light. */
    corner?: ReactNode
    children: ReactNode
}) {
    return (
        <Box sx={{ position: 'relative', paddingTop: '15px' }}>
            <Box aria-hidden sx={{ position: 'absolute', zIndex: 1, top: 0, left: 0, right: 0, height: 11, background: `${LAMP} center top no-repeat` }} />
            <Box
                sx={{
                    'position': 'relative',
                    'padding': '5px',
                    'clipPath': FRAME,
                    'background': 'linear-gradient(#ffe9b8, #c9964a 45%, #8f5f24)',
                    'animation': glow ? 'litFrame 1.8s ease-out' : 'none',
                    '@keyframes litFrame': {
                        '0%, 40%': { filter: 'brightness(1.5)' },
                        '100%': { filter: 'brightness(1)' },
                    },
                    // The dark mat between the brass and the cover
                    '&::before': { content: '""', position: 'absolute', inset: '1.5px', clipPath: 'inherit', backgroundColor: '#17120f' },
                }}>
                <Box sx={{ position: 'relative', clipPath: COVER }}>
                    {children}
                    <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(transparent 45%, rgb(9 4 1 / 0.34))', pointerEvents: 'none' }} />
                </Box>
            </Box>
            <Box aria-hidden sx={{ position: 'absolute', top: 11, left: -2, right: -2, height: 84, background: BEAM, pointerEvents: 'none' }} />
            {corner && <Box sx={{ position: 'absolute', right: 9, bottom: 9 }}>{corner}</Box>}
        </Box>
    )
}
