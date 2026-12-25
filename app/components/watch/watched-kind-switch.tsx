'use client'

/** Movies | TV at the top of Watched: a red theater sign, its two halves lit
 *  and unlit. The rays start behind the name's arch, so none cross it. */
import { Box } from '@mui/material'

import { limelight } from '@/fonts/watch'
import { colors, watchColors } from '@/lib/colors'
import type { MediaType } from '@/lib/watch/types'

import { plainButtonSx } from './watch-bits'

const KINDS: { kind: MediaType; label: string }[] = [
    { kind: 'movie', label: 'Movies' },
    { kind: 'tv', label: 'TV' },
]

export const KIND_SWITCH_HEIGHT = 52
/** From the sign's edge to the halves, just inside its brass line. */
const INSET = 4.75
/** The arches' feet, hidden behind the line. */
const FLOOR = KIND_SWITCH_HEIGHT - 4 - INSET

/** A box with a step cut out of each corner. */
const STEPPED = 'polygon(12px 0, calc(100% - 12px) 0, calc(100% - 12px) 6px, 100% 6px, 100% calc(100% - 6px), calc(100% - 12px) calc(100% - 6px), calc(100% - 12px) 100%, 12px 100%, 12px calc(100% - 6px), 0 calc(100% - 6px), 0 6px, 12px 6px)'

/** The sign's black edge, its red, and the brass line, each inside the last.
 *  Plain colors under the halves, not an image over them: phones could drop
 *  the image for a moment as the halves faded, and the line blinked red. */
const FRAME = [
    { inset: 0, color: colors.primaryBlack },
    { inset: 1, color: watchColors.signBody },
    { inset: 3.25, color: watchColors.brass },
]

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
            <svg x="50%" y={FLOOR} overflow="visible">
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
                position: 'relative',
                height: KIND_SWITCH_HEIGHT,
                flexShrink: 0,
            }}>
            {FRAME.map(({ inset, color }) => (
                <Box key={inset} aria-hidden sx={{ position: 'absolute', inset: `${inset}px`, clipPath: STEPPED, backgroundColor: color }} />
            ))}
            <Box sx={{ position: 'absolute', inset: `${INSET}px`, display: 'flex', clipPath: STEPPED }}>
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
                                    bottom: '8.25px',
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
