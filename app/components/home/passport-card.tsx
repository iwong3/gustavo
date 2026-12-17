'use client'

/**
 * PassportCard — Home's passport for when no trip is on: an open two-page
 * spread with a rubber stamp per finished trip, latest first. Each stamp
 * carries the trip, its dates and what you spent (else its length), in its
 * first country's ink — the boarding pass's inks. Tap a stamp for that
 * trip's expenses.
 *
 * Five stamps to a spread (three on top, two below, scattered and tilted);
 * more trips turn the page with ‹ › in the navy cover strip. The footer
 * totals every trip. Presentational + gallery-importable: the page builds
 * `passport` with lib/passport.
 */
import { Box, Typography } from '@mui/material'
import { IconChevronLeft, IconChevronRight, IconWorld } from '@tabler/icons-react'
import Link from 'next/link'
import { useState } from 'react'

import { colors, pressIconSx, pressTextSx } from '@/lib/colors'
import { type Passport, type PassportStamp, usdWhole } from '@/lib/passport'

const PER_SPREAD = 5
const STRIP_H = 34
const ROW_H = 104
const COVER = '#1d3b5c'
const GOLD = '#e9d9a8'
// Visa-page paper: a pale sage security print, never the page's cream
const PAPER = '#eef1e8'
const GUILLOCHE = `repeating-linear-gradient(135deg, transparent 0 9px, rgba(29,59,92,0.05) 9px 10px)`

const SHAPES = ['round', 'square', 'double'] as const
const TILTS = [-8, 5, -3, 9, -6]
/** Small vertical jitter per slot so the rows don't read as a grid. */
const NUDGE = [0, 8, -2, 4, -4]

function Stamp({ stamp, i }: { stamp: PassportStamp; i: number }) {
    const shape = SHAPES[i % SHAPES.length]
    const ink = stamp.ink
    const lineSx = {
        maxWidth: '100%',
        fontSize: 7.5,
        fontWeight: 800,
        letterSpacing: '0.04em',
        lineHeight: 1.25,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    } as const
    return (
        <Box
            component={Link}
            href={`/gustavo/trips/${stamp.slug}/expenses`}
            aria-label={`${stamp.place}, ${stamp.dates}: ${stamp.stat}`}
            sx={{
                ...pressIconSx,
                display: 'block',
                textDecoration: 'none',
                marginTop: `${NUDGE[i % NUDGE.length]}px`,
            }}>
            <Box
                sx={{
                    width: shape === 'round' ? 84 : 88,
                    height: shape === 'round' ? 84 : shape === 'square' ? 72 : 76,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingX: '6px',
                    boxSizing: 'border-box',
                    color: ink,
                    opacity: 0.88,
                    textAlign: 'center',
                    transform: `rotate(${TILTS[i % TILTS.length]}deg)`,
                    ...(shape === 'double'
                        ? { border: `4px double ${ink}`, borderRadius: '18px' }
                        : {
                              border: `2.5px solid ${ink}`,
                              borderRadius: shape === 'round' ? '50%' : '6px',
                              boxShadow: `inset 0 0 0 2px ${PAPER}, inset 0 0 0 3px ${ink}`,
                          }),
                }}>
                <Typography sx={lineSx}>{stamp.place}</Typography>
                <Typography sx={{ fontSize: 17, fontWeight: 900, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
                    {stamp.stat}
                </Typography>
                <Typography sx={{ ...lineSx, fontSize: 7, letterSpacing: '0.01em' }}>{stamp.dates}</Typography>
            </Box>
        </Box>
    )
}

const navBtnSx = {
    ...pressIconSx,
    display: 'grid',
    placeItems: 'center',
    width: 28,
    height: 28,
    padding: 0,
    border: 'none',
    background: 'none',
    color: GOLD,
    cursor: 'pointer',
    '&:disabled': { opacity: 0.3, cursor: 'default' },
} as const

export default function PassportCard({ passport }: { passport: Passport }) {
    const { stamps, trips, countries, totalUsd } = passport
    const spreads = Math.max(1, Math.ceil(stamps.length / PER_SPREAD))
    const [spread, setSpread] = useState(0)
    const page = Math.min(spread, spreads - 1)
    const shown = stamps.slice(page * PER_SPREAD, page * PER_SPREAD + PER_SPREAD)
    // A short passport (≤ 3 trips) is one row tall; otherwise every spread is two
    const rows = stamps.length > 3 ? 2 : 1

    const footer = [
        `${trips} trip${trips === 1 ? '' : 's'}`,
        countries > 0 && `${countries} countr${countries === 1 ? 'y' : 'ies'}`,
        totalUsd > 0 && `${usdWhole(totalUsd)} all time`,
    ]
        .filter(Boolean)
        .join(' · ')

    return (
        <Box
            sx={{
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '8px',
                backgroundColor: PAPER,
                boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
                overflow: 'hidden',
            }}>
            {/* The cover strip: title into Trips; page turns on the right */}
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    height: STRIP_H,
                    paddingLeft: 1.75,
                    paddingRight: 0.5,
                    backgroundColor: COVER,
                    borderBottom: `1px solid ${colors.primaryBlack}`,
                    color: GOLD,
                }}>
                <Typography
                    component={Link}
                    href="/gustavo/trips"
                    sx={{
                        ...pressTextSx,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        alignSelf: 'stretch',
                        flex: 1,
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.14em',
                        color: GOLD,
                        textDecoration: 'none',
                    }}>
                    <IconWorld size={14} stroke={2.3} />
                    PASSPORT
                </Typography>
                {spreads > 1 && (
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                        <Box component="button" type="button" aria-label="Previous pages" disabled={page === 0} onClick={() => setSpread(page - 1)} sx={navBtnSx}>
                            <IconChevronLeft size={16} stroke={2.4} />
                        </Box>
                        <Typography sx={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.12em', fontVariantNumeric: 'tabular-nums' }}>
                            {page * 2 + 1}–{page * 2 + 2} OF {spreads * 2}
                        </Typography>
                        <Box component="button" type="button" aria-label="Next pages" disabled={page === spreads - 1} onClick={() => setSpread(page + 1)} sx={navBtnSx}>
                            <IconChevronRight size={16} stroke={2.4} />
                        </Box>
                    </Box>
                )}
            </Box>

            {/* The spread: two pages with a gutter, stamps scattered across */}
            <Box
                key={page}
                sx={{
                    'position': 'relative',
                    'height': rows * ROW_H + 12,
                    'paddingY': '6px',
                    'boxSizing': 'border-box',
                    'background': GUILLOCHE,
                    'display': 'flex',
                    'flexDirection': 'column',
                    'animation': 'passportTurn 0.25s ease-out',
                    '@keyframes passportTurn': { from: { opacity: 0 }, to: { opacity: 1 } },
                    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                }}>
                <Box
                    aria-hidden
                    sx={{
                        position: 'absolute',
                        left: '50%',
                        top: 0,
                        bottom: 0,
                        width: 14,
                        marginLeft: '-7px',
                        background:
                            'linear-gradient(90deg, transparent, rgba(0,0,0,0.07) 45%, rgba(0,0,0,0.11) 50%, rgba(0,0,0,0.07) 55%, transparent)',
                    }}
                />
                {[shown.slice(0, 3), shown.slice(3)].slice(0, rows).map((row, r) => (
                    <Box
                        key={r}
                        sx={{
                            height: ROW_H,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-evenly',
                            position: 'relative',
                        }}>
                        {row.map((st, k) => (
                            <Stamp key={st.slug} stamp={st} i={page * PER_SPREAD + r * 3 + k} />
                        ))}
                    </Box>
                ))}
            </Box>

            <Typography
                sx={{
                    paddingX: 1.5,
                    paddingY: 1,
                    borderTop: `1px solid ${colors.primaryBlack}`,
                    backgroundColor: colors.primaryWhite,
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: colors.primaryBrown,
                    textAlign: 'center',
                }}>
                {footer}
            </Typography>
        </Box>
    )
}
