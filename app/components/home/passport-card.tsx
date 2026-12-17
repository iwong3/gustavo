'use client'

/**
 * PassportCard — Home's passport for when no trip is on: an open two-page
 * spread with a rubber stamp per finished trip, latest first. Each stamp
 * carries the trip, its dates and what you spent (else its length), in its
 * first country's ink — the boarding pass's inks. Tap a stamp for that
 * trip's expenses.
 *
 * Five stamps to a spread (three on top, two below, scattered and tilted);
 * more trips turn the page with a sideways swipe (the sheet lifts off the
 * gutter and follows your finger over, the next pages printed beneath) or
 * ‹ › in the navy cover strip. Printed like a real passport: "VISAS" atop
 * each page, page numbers, stitching down the gutter, the holder's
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
// Laser perforation: the glyphs seen through a grid of tiny holes
const PERF_MASK = 'radial-gradient(circle 0.95px, #000 97%, #0000) 0 0 / 2.4px 2.4px'

/** A page turn: the sheet lifts off one page about the gutter and lays over
 *  the other. `p` is how far over it is, 0 (flat where it started) to 1. */
type Turn = { to: number; dir: 1 | -1; auto: boolean }
type TurnEls = {
    sheet: HTMLElement | null
    front: HTMLElement | null
    back: HTMLElement | null
    under: HTMLElement | null
}
/** A drag past this share of the turn finishes it; so does a flick. */
const TURN_AT = 0.35
const FLICK_PX_PER_MS = 0.35
/** How far the finger travels, as a share of the width, for a whole turn. */
const TURN_TRAVEL = 0.8
const TURN_EASE = 'cubic-bezier(0.25, 0.8, 0.4, 1)'
/** Sets the turn's pose straight on the DOM — every frame of a drag, so no
 *  React render — with `ms` to ease there instead of jumping. */
function paintTurn(els: TurnEls, dir: 1 | -1, p: number, ms: number) {
    const set = (el: HTMLElement | null, prop: 'transform' | 'opacity', v: string) => {
        if (!el) return
        el.style.transition = ms ? `${prop} ${ms}ms ${TURN_EASE}` : 'none'
        el.style[prop] = v
    }
    set(els.sheet, 'transform', `rotateY(${dir * -180 * p}deg)`)
    // The sheet darkens as it stands up off the page, front then back
    set(els.front, 'opacity', String(Math.min(1, p * 2)))
    set(els.back, 'opacity', String(Math.min(1, (1 - p) * 2)))
    // …and shades the page it's uncovering until it's clear
    set(els.under, 'opacity', String(1 - p))
}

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

/** One spread — both pages' print, the gutter, its stamps. The resting
 *  spread, or a copy of one inside a page turn: `still` (not tappable,
 *  hidden from readers), cut to one `half`. */
function Spread({
    stamps,
    page,
    rows,
    holderNo,
    half,
    still,
}: {
    stamps: PassportStamp[]
    page: number
    rows: number
    holderNo?: string | null
    half?: 'left' | 'right'
    still?: boolean
}) {
    const shown = stamps.slice(page * PER_SPREAD, page * PER_SPREAD + PER_SPREAD)
    return (
        <Box
            aria-hidden={still || undefined}
            inert={still || undefined}
            sx={{
                position: 'absolute',
                inset: 0,
                paddingY: '6px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                background: `${GUILLOCHE}, ${PAPER}`,
                clipPath:
                    half === 'left'
                        ? 'inset(0 50% 0 0)'
                        : half === 'right'
                          ? 'inset(0 0 0 50%)'
                          : undefined,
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
            {[shown.slice(0, 3), shown.slice(3)].slice(0, rows).map((row, r) => (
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
    )
}

/** One face of the turning sheet; its other side shows through when it's over. */
const faceSx = {
    position: 'absolute',
    inset: 0,
    backfaceVisibility: 'hidden',
    WebkitBackfaceVisibility: 'hidden',
} as const

/** The shading across one half of the spread, darkest at the gutter. */
function halfShade(side: 'left' | 'right', alpha: number) {
    return {
        position: 'absolute',
        top: 0,
        bottom: 0,
        width: '50%',
        left: side === 'right' ? '50%' : 0,
        pointerEvents: 'none',
        opacity: 0,
        background: `linear-gradient(${side === 'right' ? 90 : 270}deg, rgba(0,0,0,${alpha}), rgba(0,0,0,${alpha * 0.25}) 70%, transparent)`,
    } as const
}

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
    const page = Math.min(spread, spreads - 1)

    // The page turn. `turning` mounts its layers; the pose (how far over the
    // sheet is) lives in `pose` and goes straight onto the DOM (paintTurn).
    const [turning, setTurning] = useState<Turn | null>(null)
    const pose = useRef<(Turn & { p: number }) | null>(null)
    const settleTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
    const sheetRef = useRef<HTMLDivElement>(null)
    const frontShadeRef = useRef<HTMLDivElement>(null)
    const backShadeRef = useRef<HTMLDivElement>(null)
    const underShadeRef = useRef<HTMLDivElement>(null)
    const els = (): TurnEls => ({
        sheet: sheetRef.current,
        front: frontShadeRef.current,
        back: backShadeRef.current,
        under: underShadeRef.current,
    })
    /** Lift a sheet toward `to`. A drag then poses it (`drag`); the ‹ ›
     *  buttons turn it right over (`auto`). One turn at a time. */
    const begin = (to: number, auto: boolean) => {
        if (pose.current || to < 0 || to >= spreads || to === page) return false
        const t: Turn = { to, dir: to > page ? 1 : -1, auto }
        pose.current = { ...t, p: 0 }
        setTurning(t)
        return true
    }
    const drag = (p: number) => {
        const t = pose.current
        if (!t) return
        t.p = p
        paintTurn(els(), t.dir, p, 0)
    }
    /** Let go: the sheet eases the rest of the way over (1) or back (0). */
    const settle = (target: 0 | 1) => {
        const t = pose.current
        if (!t) return
        const ms = Math.round(160 + 340 * Math.abs(target - t.p))
        t.p = target
        paintTurn(els(), t.dir, target, ms)
        settleTimer.current = setTimeout(() => {
            if (target === 1) setSpread(t.to)
            pose.current = null
            setTurning(null)
        }, ms + 20)
    }
    const turn = (to: number) => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            if (!pose.current) setSpread(to)
        } else begin(to, true)
    }
    useEffect(() => () => clearTimeout(settleTimer.current), [])

    // Swipe to turn (code-guide § Touch Gesture Conventions). The spread only
    // claims a sideways drag toward a page it has — at the first or last
    // page the drag falls through to Home's Trips ⇄ Health swipe.
    const areaRef = useRef<HTMLDivElement>(null)
    const latest = useRef({ page, spreads, begin, drag, settle })
    useEffect(() => {
        latest.current = { page, spreads, begin, drag, settle }
    })
    // A new turn's layers are up: pose them before paint, and for ‹ › turn
    // the sheet right over
    useLayoutEffect(() => {
        const t = pose.current
        if (!turning || !t) return
        paintTurn(els(), t.dir, t.p, 0)
        if (t.auto) {
            sheetRef.current?.getBoundingClientRect() // commit the start pose
            latest.current.settle(1)
        }
    }, [turning])
    useEffect(() => {
        const area = areaRef.current
        if (!area) return
        let x0 = 0
        let y0 = 0
        let t0 = 0
        let dx = 0
        let dir: 1 | -1 = 1
        let lock: 'x' | 'y' | null = null
        let owned = false
        let posing = false
        const onStart = (e: TouchEvent) => {
            if (e.touches.length !== 1) return
            x0 = e.touches[0].clientX
            y0 = e.touches[0].clientY
            t0 = Date.now()
            dx = 0
            lock = null
            owned = false
            posing = false
        }
        const onMove = (e: TouchEvent) => {
            if (lock === 'y' || e.touches.length !== 1) return
            const mx = e.touches[0].clientX - x0
            const my = e.touches[0].clientY - y0
            const { page: p, spreads: n, begin, drag } = latest.current
            if (!lock) {
                if (Math.hypot(mx, my) < 5) return
                dir = mx < 0 ? 1 : -1
                const to = p + dir
                if (Math.abs(my) >= Math.abs(mx) || to < 0 || to >= n) {
                    lock = 'y'
                    return
                }
                lock = 'x'
                owned = true
                // A sheet still settling from the last turn: this drag is
                // ours (so Home's swipe doesn't take it) but turns nothing
                posing = begin(to, false)
            }
            if (!owned) return
            if (e.cancelable) e.preventDefault()
            dx = mx
            if (!posing) return
            // The sheet's edge follows the finger; back past where it
            // started, the sheet just lies flat
            const travel = area.clientWidth * TURN_TRAVEL
            drag(Math.min(1, Math.max(0, (-dir * dx) / travel)))
        }
        const onEnd = (e: TouchEvent) => {
            if (!owned) return
            owned = false
            // A drag is not a tap: keep the stamp under the finger from opening
            if (e.cancelable) e.preventDefault()
            if (!posing) return
            const along = -dir * dx
            const far = along > area.clientWidth * TURN_TRAVEL * TURN_AT
            const flick =
                along > 24 &&
                along / Math.max(1, Date.now() - t0) > FLICK_PX_PER_MS
            latest.current.settle(far || flick ? 1 : 0)
        }
        const onCancel = () => {
            if (owned && posing) latest.current.settle(0)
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
    // Which halves a turn moves: forward lifts the right page, back the left
    const lifts = turning?.dir === -1 ? 'left' : 'right'
    const stays = lifts === 'right' ? 'left' : 'right'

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
                    perspective: '1600px',
                    // Sideways is ours (when there's a page to turn); up/down scrolls
                    touchAction: spreads > 1 ? 'pan-y' : 'auto',
                }}>
                {/* At rest, and still mounted under a turn: a touch that
                    starts on a stamp keeps reporting to it */}
                <Spread
                    stamps={stamps}
                    page={page}
                    rows={rows}
                    holderNo={holderNo}
                />
                {turning && (
                    <>
                        {/* Underneath: the pages being turned to */}
                        <Spread
                            stamps={stamps}
                            page={turning.to}
                            rows={rows}
                            holderNo={holderNo}
                            still
                        />
                        <Box ref={underShadeRef} sx={halfShade(lifts, 0.22)} />
                        {/* The page that stays put */}
                        <Spread
                            stamps={stamps}
                            page={page}
                            rows={rows}
                            holderNo={holderNo}
                            half={stays}
                            still
                        />
                        {/* The sheet, turning about the gutter: this page on
                            its front, the next spread's facing page on its back */}
                        <Box
                            ref={sheetRef}
                            aria-hidden
                            sx={{
                                position: 'absolute',
                                inset: 0,
                                transformStyle: 'preserve-3d',
                                pointerEvents: 'none',
                            }}>
                            <Box sx={faceSx}>
                                <Spread
                                    stamps={stamps}
                                    page={page}
                                    rows={rows}
                                    holderNo={holderNo}
                                    half={lifts}
                                    still
                                />
                                <Box ref={frontShadeRef} sx={halfShade(lifts, 0.28)} />
                            </Box>
                            <Box sx={{ ...faceSx, transform: 'rotateY(180deg)' }}>
                                <Spread
                                    stamps={stamps}
                                    page={turning.to}
                                    rows={rows}
                                    holderNo={holderNo}
                                    half={stays}
                                    still
                                />
                                <Box ref={backShadeRef} sx={halfShade(stays, 0.28)} />
                            </Box>
                        </Box>
                    </>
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
