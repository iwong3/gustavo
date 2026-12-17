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
 * finger, then a sheet flips over the gutter) or ‹ › in the navy cover
 * strip. Printed like a real passport: "VISAS" atop each page, page
 * numbers, stitching down the gutter, a rosette watermark, the holder's
 * passport number perforated down the edge, and the totals as a
 * machine-readable line. Presentational + gallery-importable: the page
 * builds `passport` with lib/passport.
 */
import { Box, Typography } from '@mui/material'
import {
    IconChevronLeft,
    IconChevronRight,
    IconWorld,
} from '@tabler/icons-react'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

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

// Printed matter on the pages: navy at low strength, under the stamps
const PRINT = 'rgba(29,59,92,0.42)'
const MONO = 'var(--font-mono, monospace)'
// The machine-readable line's filler chevrons, faded back
const CHEVRON = '#c9b99a'
const SERIF = 'var(--font-serif)'
// The page's watermark: fine spokes over fine rings, faded out at the rim
const ROSETTE = [
    'repeating-conic-gradient(from 0deg, rgba(29,59,92,0.07) 0 3deg, transparent 3deg 9deg)',
    'repeating-radial-gradient(circle, transparent 0 6px, rgba(29,59,92,0.06) 6px 7px)',
].join(', ')
const ROSETTE_FADE = 'radial-gradient(circle, #000 0 60%, #0000 72%)'
// Laser perforation: the glyphs seen through a grid of tiny holes
const PERF_MASK = 'radial-gradient(circle 0.95px, #000 97%, #0000) 0 0 / 2.4px 2.4px'
const FLIP_MS = 500

const SHAPES = ['round', 'square', 'double'] as const
const TILTS = [-8, 5, -3, 9, -6]
/** Small vertical jitter per slot so the rows don't read as a grid. */
const NUDGE = [0, 8, -2, 4, -4]

/** Shrink one line of text from `base` px until it fits its box; below
 *  `min`, either wrap it onto more lines (`wrap`) or hold at `min`. Sizes
 *  the DOM node directly (no state), and again once web fonts land, since
 *  they change the width. */
function useFitText(text: string, base: number, min: number, wrap: boolean) {
    const ref = useRef<HTMLElement>(null)
    useLayoutEffect(() => {
        const el = ref.current
        if (!el) return
        const fit = () => {
            el.style.fontSize = ''
            el.style.whiteSpace = ''
            const over = el.scrollWidth / el.clientWidth
            if (!Number.isFinite(over) || over <= 1.01) return
            const size = Math.floor((base / over) * 10) / 10
            el.style.fontSize = `${Math.max(size, min)}px`
            if (size < min && wrap) el.style.whiteSpace = 'normal'
        }
        fit()
        void document.fonts?.ready.then(fit)
    }, [text, base, min, wrap])
    return ref
}

function Stamp({ stamp, i }: { stamp: PassportStamp; i: number }) {
    const shape = SHAPES[i % SHAPES.length]
    const ink = stamp.ink
    const placeRef = useFitText(stamp.place, 7.5, 5.5, true)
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
                {stamp.flags.length > 0 && (
                    <Box
                        component="span"
                        aria-hidden
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '2px',
                            fontSize: 9,
                            lineHeight: 1.15,
                            whiteSpace: 'nowrap',
                            marginBottom: '1px',
                        }}>
                        {stamp.flags.slice(0, 3).join('')}
                        {stamp.flags.length > 3 && (
                            <Box component="span" sx={{ fontSize: 7, fontWeight: 800 }}>
                                +{stamp.flags.length - 3}
                            </Box>
                        )}
                    </Box>
                )}
                <Box
                    component="span"
                    ref={placeRef}
                    sx={{
                        ...lineSx,
                        display: '-webkit-box',
                        WebkitBoxOrient: 'vertical',
                        WebkitLineClamp: 3,
                        width: '100%',
                        fontFamily: 'inherit',
                        wordBreak: 'break-word',
                    }}>
                    {stamp.place}
                </Box>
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

export default function PassportCard({
    passport,
    holderNo,
}: {
    passport: Passport
    /** The holder's passport number (lib/passport passportNumber), perforated
     *  down the page edge; left off until it's known. */
    holderNo?: string | null
}) {
    const { stamps, trips, countries, totalUsd } = passport
    const spreads = Math.max(1, Math.ceil(stamps.length / PER_SPREAD))
    const [spread, setSpread] = useState(0)
    /** The sheet flipping over the gutter: which way, and a key per turn. */
    const [flip, setFlip] = useState<{ dir: 1 | -1; n: number } | null>(null)
    const page = Math.min(spread, spreads - 1)
    const turn = (to: number) => {
        const dir = to > page ? 1 : -1
        setFlip((f) => ({ dir, n: (f?.n ?? 0) + 1 }))
        setSpread(to)
    }
    // The sheet clears itself when its turn is done — by timer, not
    // animationend, which never fires under reduced motion (display: none)
    useEffect(() => {
        if (!flip) return
        const t = setTimeout(() => setFlip(null), FLIP_MS + 50)
        return () => clearTimeout(t)
    }, [flip])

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

    // The totals, machine-readable style: "7<TRIPS << 11<COUNTRIES << …"
    const totals = [
        { n: String(trips), label: trips === 1 ? 'TRIP' : 'TRIPS' },
        countries > 0 && {
            n: String(countries),
            label: countries === 1 ? 'COUNTRY' : 'COUNTRIES',
        },
        totalUsd > 0 && { n: usdWhole(totalUsd), label: 'TOTAL' },
    ].filter((t): t is { n: string; label: string } => !!t)
    const totalsText = totals
        .map((t) => `${t.n} ${t.label.toLowerCase()}`)
        .join(' · ')
    const totalsRef = useFitText(totalsText, 11, 8, false)
    const rosette = rows === 2 ? 150 : 104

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
                    position: 'relative',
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
                        // The new pages show through as the sheet turns over them
                        'animation': flip
                            ? `passportShow ${FLIP_MS}ms ease-out`
                            : 'none',
                        '@keyframes passportShow': {
                            from: { opacity: 0 },
                            to: { opacity: 1 },
                        },
                        '@media (prefers-reduced-motion: reduce)': {
                            animation: 'none',
                        },
                    }}>
                    {/* Printed on every page, under the stamps */}
                    {[0, 1].map((side) => (
                        <Box
                            key={side}
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                top: 0,
                                bottom: 0,
                                left: side ? '50%' : 0,
                                width: '50%',
                                pointerEvents: 'none',
                            }}>
                            <Box
                                sx={{
                                    position: 'absolute',
                                    left: '50%',
                                    top: '50%',
                                    width: rosette,
                                    height: rosette,
                                    margin: `${-rosette / 2}px 0 0 ${-rosette / 2}px`,
                                    borderRadius: '50%',
                                    opacity: 0.5,
                                    background: ROSETTE,
                                    mask: ROSETTE_FADE,
                                    WebkitMask: ROSETTE_FADE,
                                }}
                            />
                            <Box
                                sx={{
                                    position: 'absolute',
                                    top: 4,
                                    left: 0,
                                    right: 0,
                                    textAlign: 'center',
                                    fontFamily: SERIF,
                                    fontSize: 7,
                                    fontWeight: 700,
                                    letterSpacing: '0.32em',
                                    color: PRINT,
                                }}>
                                VISAS
                            </Box>
                            <Box
                                sx={{
                                    position: 'absolute',
                                    bottom: 3,
                                    [side ? 'right' : 'left']: 9,
                                    fontFamily: SERIF,
                                    fontSize: 8,
                                    fontWeight: 600,
                                    color: PRINT,
                                }}>
                                {page * 2 + side + 1}
                            </Box>
                        </Box>
                    ))}
                    {holderNo && (
                        <Box
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                right: 4,
                                top: '50%',
                                transform: 'translateY(-50%)',
                                writingMode: 'vertical-rl',
                                fontFamily: MONO,
                                fontSize: 11,
                                fontWeight: 900,
                                letterSpacing: '0.18em',
                                color: 'rgba(29,59,92,0.45)',
                                mask: PERF_MASK,
                                WebkitMask: PERF_MASK,
                                pointerEvents: 'none',
                            }}>
                            {holderNo}
                        </Box>
                    )}
                    {/* The gutter: a fold shadow, stitched down the middle */}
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
                    <Box
                        aria-hidden
                        sx={{
                            position: 'absolute',
                            left: '50%',
                            top: 6,
                            bottom: 6,
                            marginLeft: '-0.75px',
                            borderLeft: '1.5px dashed rgba(29,59,92,0.35)',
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
                                    // Keep stamps clear of the perforated edge
                                    paddingX: '14px',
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
                {/* The turning sheet: lifts off one page and lays over the
                    other, about the gutter, as the new pages show through */}
                {flip && (
                    <Box
                        key={flip.n}
                        aria-hidden
                        sx={{
                            'position': 'absolute',
                            'top': 0,
                            'bottom': 0,
                            'width': '50%',
                            'left': flip.dir === 1 ? '50%' : 0,
                            'zIndex': 3,
                            'pointerEvents': 'none',
                            'transformOrigin':
                                flip.dir === 1 ? 'left center' : 'right center',
                            // Darker toward the gutter, where the sheet bends
                            'background': `linear-gradient(${flip.dir === 1 ? 90 : 270}deg, rgba(0,0,0,0.12), transparent 35%), ${GUILLOCHE}, ${PAPER}`,
                            'animation': `${flip.dir === 1 ? 'passportFlipFwd' : 'passportFlipBack'} ${FLIP_MS}ms ease-in-out forwards`,
                            '@keyframes passportFlipFwd': {
                                from: {
                                    transform: 'perspective(900px) rotateY(0deg)',
                                    filter: 'brightness(1)',
                                },
                                '50%': { filter: 'brightness(0.86)' },
                                to: {
                                    transform:
                                        'perspective(900px) rotateY(-180deg)',
                                    filter: 'brightness(1)',
                                },
                            },
                            '@keyframes passportFlipBack': {
                                from: {
                                    transform: 'perspective(900px) rotateY(0deg)',
                                    filter: 'brightness(1)',
                                },
                                '50%': { filter: 'brightness(0.86)' },
                                to: {
                                    transform:
                                        'perspective(900px) rotateY(180deg)',
                                    filter: 'brightness(1)',
                                },
                            },
                            '@media (prefers-reduced-motion: reduce)': {
                                display: 'none',
                            },
                        }}
                    />
                )}
            </Box>

            {/* The totals as a machine-readable line */}
            <Box
                ref={totalsRef}
                role="img"
                aria-label={totalsText}
                sx={{
                    textAlign: 'center',
                    paddingX: 1.5,
                    paddingY: 1,
                    borderTop: `1px solid ${colors.primaryBlack}`,
                    backgroundColor: colors.primaryWhite,
                    fontFamily: MONO,
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: '0.06em',
                    lineHeight: 1.3,
                    color: colors.primaryBrown,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                }}>
                {totals.map((t, k) => (
                    <Box component="span" key={t.label} aria-hidden>
                        {k > 0 && (
                            <Box component="span" sx={{ color: CHEVRON, paddingX: '0.3em', letterSpacing: '0.02em' }}>
                                {'<<'}
                            </Box>
                        )}
                        <Box component="span" sx={{ fontWeight: 700, color: colors.primaryBlack }}>
                            {t.n}
                        </Box>
                        {'<'}
                        {t.label}
                    </Box>
                ))}
            </Box>
        </Box>
    )
}
