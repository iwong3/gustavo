'use client'

/** Movies | TV at the top of Watched: a red theater sign, its two halves lit
 *  and unlit. The rays start behind the name's arch, so none cross it. */
import { Box } from '@mui/material'

import { limelight } from '@/fonts/watch'
import { watchColors } from '@/lib/colors'
import type { MediaType } from '@/lib/watch/types'

import { plainButtonSx } from './watch-bits'

const KINDS: { kind: MediaType; label: string }[] = [
    { kind: 'movie', label: 'Movies' },
    { kind: 'tv', label: 'TV' },
]

export const KIND_SWITCH_HEIGHT = 52
/** From the sign's edge to its brass line. */
const INSET = 4
const INNER = KIND_SWITCH_HEIGHT - INSET * 2

/** A box with a step cut out of each corner. */
const STEPPED = 'polygon(12px 0, calc(100% - 12px) 0, calc(100% - 12px) 6px, 100% 6px, 100% calc(100% - 6px), calc(100% - 12px) calc(100% - 6px), calc(100% - 12px) 100%, 12px 100%, 12px calc(100% - 6px), 0 calc(100% - 6px), 0 6px, 12px 6px)'

/** The sign's black edge and the brass line inside it. */
const FRAME = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44"><g fill="none"><path d="M12.500 .5h19v6h12v31h-12v6h-19v-6h-12v-31h12z" stroke="#090401"/><path d="M16 4h12v6h12v24h-12v6h-12v-6h-12v-24h12z" stroke="${watchColors.brass}" stroke-width="1.500"/></g></svg>`,
)}") 18 / 18px stretch`

const RAYS = [-80, -64, -48, -32, -16, 0, 16, 32, 48, 64, 80]
const ARCH = 'M-50 0V-22C-50 -34 -30 -38 0 -38S50 -34 50 -22V0'
const ARCH_INSIDE = 'M-46.500 0V-21C-46.500 -31 -28 -34.500 0 -34.500S46.500 -31 46.500 -21V0'

const fadeSx = {
    'transition': 'opacity 0.2s, color 0.2s',
    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
} as const

/** One half's wall, rays and arch, from the middle of its bottom edge. */
function Half({ lit }: { lit: boolean }) {
    const line = lit ? watchColors.brass : watchColors.brassOff
    return (
        <>
            <rect width="100%" height="100%" fill={lit ? watchColors.sign : watchColors.signOff} />
            <svg x="50%" y={INNER} overflow="visible">
                <g fill={lit ? watchColors.lampBeam : watchColors.brassOff} opacity={lit ? 0.65 : 0.25}>
                    {/* Long enough for the widest screen */}
                    {RAYS.map((a) => <path key={a} d="M0 0L-48 -600H48Z" transform={`rotate(${a})`} />)}
                </g>
                <path d={ARCH} fill={lit ? watchColors.signBody : watchColors.archOff} stroke={line} strokeWidth={1.3} />
                <path d={ARCH_INSIDE} fill="none" stroke={line} strokeWidth={0.9} />
            </svg>
        </>
    )
}

export function WatchedKindSwitch({ kind, onPick }: {
    /** Null = not known yet: both unlit. */
    kind: MediaType | null
    /** None while loading. */
    onPick?: (kind: MediaType) => void
}) {
    return (
        <Box
            role="group"
            aria-label="Movies or TV"
            inert={!onPick}
            sx={{
                'position': 'relative',
                'height': KIND_SWITCH_HEIGHT,
                'flexShrink': 0,
                'padding': `${INSET}px`,
                'boxSizing': 'border-box',
                'backgroundColor': watchColors.signBody,
                'clipPath': STEPPED,
                '&::after': {
                    content: '""',
                    position: 'absolute',
                    inset: 0,
                    border: '18px solid transparent',
                    borderImage: FRAME,
                    pointerEvents: 'none',
                },
            }}>
            <Box sx={{ display: 'flex', height: INNER, clipPath: STEPPED }}>
                {KINDS.map(({ kind: k, label }) => {
                    const on = k === kind
                    return (
                        <Box
                            key={k}
                            component="button"
                            type="button"
                            aria-pressed={on}
                            onClick={() => onPick?.(k)}
                            sx={{
                                ...plainButtonSx,
                                'position': 'relative',
                                'flex': 1,
                                'minWidth': 0,
                                'overflow': 'hidden',
                                '&:active > span': { opacity: 0.55 },
                                '&:focus-visible': { outline: `2px solid ${watchColors.signName}`, outlineOffset: '-6px' },
                            }}>
                            <Box component="svg" aria-hidden sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
                                <Half lit={false} />
                                <Box component="g" sx={{ ...fadeSx, opacity: on ? 1 : 0 }}><Half lit /></Box>
                            </Box>
                            <Box
                                component="span"
                                sx={{
                                    ...fadeSx,
                                    position: 'absolute',
                                    left: 0,
                                    right: 0,
                                    bottom: 9,
                                    textAlign: 'center',
                                    fontFamily: limelight.style.fontFamily,
                                    fontSize: 17,
                                    lineHeight: 1,
                                    color: on ? watchColors.signName : watchColors.nameOff,
                                    textShadow: on ? `0 0 7px ${watchColors.brass}` : 'none',
                                }}>
                                {label}
                            </Box>
                        </Box>
                    )
                })}
            </Box>
        </Box>
    )
}
