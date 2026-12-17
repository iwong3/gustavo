'use client'

/**
 * PassportCard — Home's passport for when no trip is on: an open two-page
 * spread with a rubber stamp per finished trip, latest first. Each stamp
 * carries the trip, its dates and what you spent (else its length), in its
 * first country's ink — the boarding pass's inks. Tap a stamp for that
 * trip's expenses.
 *
 * Five stamps to a spread (three on top, two below, scattered and tilted);
 * more trips turn the page with a sideways swipe (the page follows your
 * finger) or ‹ › in the navy cover strip. The footer
 * totals every trip. Presentational + gallery-importable: the page builds
 * `passport` with lib/passport.
 */
import { Box, Typography } from '@mui/material'
import {
    IconChevronLeft,
    IconChevronRight,
    IconWorld,
} from '@tabler/icons-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

import { colors, pressIconSx, pressTextSx } from '@/lib/colors'
import { type Passport, type PassportStamp, usdWhole } from '@/lib/passport'

const PER_SPREAD = 5
/** A drag past this share of the width turns the page; so does a flick. */
const TURN_AT = 0.25
const FLICK_PX_PER_MS = 0.35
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
                    height:
                        shape === 'round' ? 84 : shape === 'square' ? 72 : 76,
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
                <Typography
                    sx={{
                        fontSize: 17,
                        fontWeight: 900,
                        lineHeight: 1.15,
                        fontVariantNumeric: 'tabular-nums',
                    }}>
                    {stamp.stat}
                </Typography>
                <Typography
                    sx={{ ...lineSx, fontSize: 7, letterSpacing: '0.01em' }}>
                    {stamp.dates}
                </Typography>
            </Box>
        </Box>
    )
}

const navBtnSx = {
    ...pressIconSx,
    'display': 'grid',
    'placeItems': 'center',
    'width': 28,
    'height': 28,
    'padding': 0,
    'border': 'none',
    'background': 'none',
    'color': GOLD,
    'cursor': 'pointer',
    '&:disabled': { opacity: 0.3, cursor: 'default' },
} as const

export default function PassportCard({ passport }: { passport: Passport }) {
    const { stamps, trips, countries, totalUsd } = passport
    const spreads = Math.max(1, Math.ceil(stamps.length / PER_SPREAD))
    const [spread, setSpread] = useState(0)
    /** Which way the last turn went: the new page slides in from that side. */
    const [dir, setDir] = useState<-1 | 0 | 1>(0)
    const page = Math.min(spread, spreads - 1)
    const turn = (to: number) => {
        setDir(to > page ? 1 : -1)
        setSpread(to)
    }

    // Swipe to turn (code-guide § Touch Gesture Conventions). The spread only
    // claims a sideways drag toward a page it has — at the first or last
    // page the drag falls through to Home's Trips ⇄ Health swipe.
    const areaRef = useRef<HTMLDivElement>(null)
    const pageElRef = useRef<HTMLDivElement>(null)
    const latest = useRef({ page, spreads, turn })
    useEffect(() => {
        latest.current = { page, spreads, turn }
    })
    useEffect(() => {
        const area = areaRef.current
        if (!area) return
        let x0 = 0
        let y0 = 0
        let t0 = 0
        let dx = 0
        let lock: 'x' | 'y' | null = null
        let owned = false
        const slide = (x: number, animate: boolean) => {
            const el = pageElRef.current
            if (!el) return
            el.style.transition = animate ? 'transform 0.2s ease-out' : 'none'
            el.style.transform = x ? `translateX(${x}px)` : ''
        }
        const onStart = (e: TouchEvent) => {
            if (e.touches.length !== 1) return
            x0 = e.touches[0].clientX
            y0 = e.touches[0].clientY
            t0 = Date.now()
            dx = 0
            lock = null
            owned = false
        }
        const onMove = (e: TouchEvent) => {
            if (lock === 'y' || e.touches.length !== 1) return
            const mx = e.touches[0].clientX - x0
            const my = e.touches[0].clientY - y0
            const { page: p, spreads: n } = latest.current
            if (!lock) {
                if (Math.hypot(mx, my) < 5) return
                const to = mx < 0 ? p + 1 : p - 1
                if (Math.abs(my) >= Math.abs(mx) || to < 0 || to >= n) {
                    lock = 'y'
                    return
                }
                lock = 'x'
                owned = true
            }
            if (!owned) return
            if (e.cancelable) e.preventDefault()
            dx = mx
            // Back past where it started, toward no page: resist
            const blocked = (dx < 0 && p >= n - 1) || (dx > 0 && p <= 0)
            slide(blocked ? dx / 4 : dx, false)
        }
        const onEnd = (e: TouchEvent) => {
            if (!owned) return
            owned = false
            // A drag is not a tap: keep the stamp under the finger from opening
            if (e.cancelable) e.preventDefault()
            const { page: p, spreads: n, turn: go } = latest.current
            const to = dx < 0 ? p + 1 : p - 1
            const far = Math.abs(dx) > area.clientWidth * TURN_AT
            const flick =
                Math.abs(dx) > 24 &&
                Math.abs(dx) / Math.max(1, Date.now() - t0) > FLICK_PX_PER_MS
            if ((far || flick) && to >= 0 && to < n) go(to)
            else slide(0, true)
        }
        const onCancel = () => {
            if (owned) slide(0, true)
            owned = false
        }
        area.addEventListener('touchstart', onStart, { passive: true })
        area.addEventListener('touchmove', onMove, { passive: false })
        area.addEventListener('touchend', onEnd, { passive: false })
        area.addEventListener('touchcancel', onCancel, { passive: true })
        return () => {
            area.removeEventListener('touchstart', onStart)
            area.removeEventListener('touchmove', onMove)
            area.removeEventListener('touchend', onEnd)
            area.removeEventListener('touchcancel', onCancel)
        }
    }, [])
    const shown = stamps.slice(
        page * PER_SPREAD,
        page * PER_SPREAD + PER_SPREAD
    )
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
                        <Box
                            component="button"
                            type="button"
                            aria-label="Previous pages"
                            disabled={page === 0}
                            onClick={() => turn(page - 1)}
                            sx={navBtnSx}>
                            <IconChevronLeft size={16} stroke={2.4} />
                        </Box>
                        <Typography
                            sx={{
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.12em',
                                fontVariantNumeric: 'tabular-nums',
                            }}>
                            {page * 2 + 1}–{page * 2 + 2} OF {spreads * 2}
                        </Typography>
                        <Box
                            component="button"
                            type="button"
                            aria-label="Next pages"
                            disabled={page === spreads - 1}
                            onClick={() => turn(page + 1)}
                            sx={navBtnSx}>
                            <IconChevronRight size={16} stroke={2.4} />
                        </Box>
                    </Box>
                )}
            </Box>

            {/* The spread: two pages with a gutter, stamps scattered across */}
            <Box
                ref={areaRef}
                sx={{
                    height: rows * ROW_H + 12,
                    overflow: 'hidden',
                    background: GUILLOCHE,
                    // Sideways is ours (when there's a page to turn); up/down scrolls
                    touchAction: spreads > 1 ? 'pan-y' : 'auto',
                }}>
                <Box
                    key={page}
                    ref={pageElRef}
                    sx={{
                        'position': 'relative',
                        'height': '100%',
                        'paddingY': '6px',
                        'boxSizing': 'border-box',
                        'display': 'flex',
                        'flexDirection': 'column',
                        // The new page slides in from the side you swiped toward
                        '--from': `${dir * 45}%`,
                        'animation': dir
                            ? 'passportTurn 0.24s ease-out'
                            : 'none',
                        '@keyframes passportTurn': {
                            from: {
                                opacity: 0,
                                transform: 'translateX(var(--from))',
                            },
                            to: { opacity: 1, transform: 'none' },
                        },
                        '@media (prefers-reduced-motion: reduce)': {
                            animation: 'none',
                        },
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
                    {[shown.slice(0, 3), shown.slice(3)]
                        .slice(0, rows)
                        .map((row, r) => (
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
                                    <Stamp
                                        key={st.slug}
                                        stamp={st}
                                        i={page * PER_SPREAD + r * 3 + k}
                                    />
                                ))}
                            </Box>
                        ))}
                </Box>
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
