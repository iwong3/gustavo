'use client'

/**
 * OngoingTripsFab — the trips page's ticket button for ongoing trips (no end
 * date, e.g. a local eats log). They stay out of the page's Now / Upcoming /
 * Past sections; this 40px ticket sits above the + FAB instead, and tapping it
 * grows the button itself into the "Ongoing" card: the same box animates its
 * width, height and corner radius out from the bottom-right corner while the
 * icon cross-fades into the card's rows. Each row opens its trip; its + adds
 * an expense to it directly.
 *
 * Portaled to <body> (like PageActionBar): iOS clips position-fixed elements
 * inside #main-scroll to the scroller's bounds. Positioned to match the
 * shell's ContentFab — same content box, same column padding — so it lines up
 * over the + at every width. Presentational and gallery-importable: trips in
 * via props, `defaultOpen` / `inline` for specimens.
 */
import { Box, Typography } from '@mui/material'
import { IconPlus, IconTicket, IconX } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import {
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react'
import { createPortal } from 'react-dom'

import { colors, hardShadow, pressRowSx, pressShadowSx } from '@/lib/colors'
import { columnPaddingX } from '@/lib/layout'
import type { TripSummary } from '@/lib/types'
import { canAddExpense } from 'utils/permissions'
import { formatRelativeTime } from 'utils/time'
import { prefetchTripData } from 'utils/trip-prefetch'

// Same family as the boarding-pass strips (sage / slate / yellow): the
// ongoing ("season pass") tint.
export const ONGOING_STRIP = '#f3c6a5'

const BUTTON = 40
const FAB = 48
const GAP = 14
const CARD_WIDTH = 264
const HEADER_HEIGHT = 56 // the shell's header (app-shell.tsx)
const TAB_BAR_HEIGHT = 64
const EASE = 'cubic-bezier(0.2, 0.9, 0.3, 1)'
const MORPH_MS = 260

const emptySubscribe = () => () => {}
const useIsoLayout = typeof window !== 'undefined' ? useLayoutEffect : useEffect

type Props = {
    /** Ongoing trips to list, in display order. Renders nothing when empty. */
    trips: TripSummary[]
    /** Gallery: start open. */
    defaultOpen?: boolean
    /** Gallery: render in place (relative box) instead of portaled + fixed. */
    inline?: boolean
}

export function OngoingTripsFab({ trips, defaultOpen = false, inline = false }: Props) {
    const queryClient = useQueryClient()
    const [open, setOpen] = useState(defaultOpen)
    const contentRef = useRef<HTMLDivElement>(null)
    const [cardHeight, setCardHeight] = useState(0)

    // The card's natural height, so the box can animate to it (height: auto
    // can't transition). Re-measured if the rows change while it's open.
    useIsoLayout(() => {
        const el = contentRef.current
        if (!el) return
        const measure = () => setCardHeight(el.offsetHeight)
        measure()
        const ro = new ResizeObserver(measure)
        ro.observe(el)
        return () => ro.disconnect()
    }, [trips.length])

    const toggle = useCallback(() => {
        setOpen((wasOpen) => {
            // Opening: warm each trip so a row tap lands on loaded data
            if (!wasOpen) for (const t of trips) prefetchTripData(queryClient, t.id)
            return !wasOpen
        })
    }, [trips, queryClient])

    // Escape closes (keyboard / desktop)
    useEffect(() => {
        if (!open) return
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [open])

    const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false)
    if (trips.length === 0) return null
    if (!inline && !mounted) return null

    const morph = (
        <Box
            sx={{
                position: 'relative',
                pointerEvents: 'auto',
                // Centered over the 48px FAB below it
                marginRight: `${(FAB - BUTTON) / 2}px`,
                boxSizing: 'border-box',
                width: open ? CARD_WIDTH : BUTTON,
                // + the 1px border top and bottom (border-box)
                height: open ? (cardHeight ? cardHeight + 2 : 'auto') : BUTTON,
                borderRadius: open ? '10px' : `${BUTTON / 2}px`,
                backgroundColor: open ? colors.primaryWhite : ONGOING_STRIP,
                ...hardShadow,
                overflow: 'hidden',
                transition: [
                    `width ${MORPH_MS}ms ${EASE}`,
                    `height ${MORPH_MS}ms ${EASE}`,
                    `border-radius ${MORPH_MS}ms ${EASE}`,
                    `background-color ${MORPH_MS}ms ${EASE}`,
                ].join(', '),
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}>
            {/* The card, pinned to the bottom-right corner the box grows from,
                so the rows unfold upward and leftward out of the button */}
            <Box
                ref={contentRef}
                aria-hidden={!open}
                sx={{
                    position: 'absolute',
                    right: 0,
                    bottom: 0,
                    width: CARD_WIDTH - 2, // inside the 1px border
                    opacity: open ? 1 : 0,
                    visibility: open ? 'visible' : 'hidden',
                    transition: open
                        ? `opacity 160ms ease-out 90ms, visibility 0s`
                        : `opacity 90ms ease-in, visibility 0s 90ms`,
                }}>
                <OngoingCard trips={trips} onClose={() => setOpen(false)} />
            </Box>

            {/* The resting button: the ticket */}
            <Box
                component="button"
                type="button"
                onClick={toggle}
                aria-label="Ongoing trips"
                aria-expanded={open}
                tabIndex={open ? -1 : 0}
                sx={{
                    position: 'absolute',
                    right: 0,
                    bottom: 0,
                    width: BUTTON - 2, // inside the 1px border
                    height: BUTTON - 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: 0,
                    border: 'none',
                    background: 'none',
                    color: colors.primaryBlack,
                    cursor: 'pointer',
                    opacity: open ? 0 : 1,
                    pointerEvents: open ? 'none' : 'auto',
                    transition: open ? 'opacity 80ms ease-in' : `opacity 140ms ease-out 120ms`,
                    '&:active': { transform: 'translate(1px, 1px)' },
                }}>
                <IconTicket size={21} stroke={2} />
            </Box>
        </Box>
    )

    if (inline) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'flex-end', minHeight: cardHeight + 2 }}>
                {morph}
            </Box>
        )
    }

    // Same content box as the shell's ContentFab: between the header and the
    // tab bar, column-padded, 16px in from the corner — lifted above the +.
    const contentBox = {
        position: 'fixed',
        top: `calc(${HEADER_HEIGHT}px + env(safe-area-inset-top, 0px))`,
        bottom: `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`,
        left: 0,
        right: 0,
    } as const

    return createPortal(
        <>
            {/* Scrim: dims the list a touch, and a tap anywhere outside closes */}
            <Box
                onClick={() => setOpen(false)}
                sx={{
                    ...contentBox,
                    zIndex: 6,
                    backgroundColor: `${colors.primaryBlack}1f`,
                    opacity: open ? 1 : 0,
                    pointerEvents: open ? 'auto' : 'none',
                    transition: `opacity ${MORPH_MS}ms ${EASE}`,
                }}
            />
            <Box
                sx={{
                    ...contentBox,
                    zIndex: 7,
                    pointerEvents: 'none',
                    display: 'flex',
                    alignItems: 'flex-end',
                    justifyContent: 'flex-end',
                    paddingY: 2,
                    paddingX: columnPaddingX(16),
                    // Sit above the + FAB, which keeps the corner
                    paddingBottom: `${16 + FAB + GAP}px`,
                }}>
                {morph}
            </Box>
        </>,
        document.body
    )
}

/** Room the list needs below its last pass so the ticket doesn't cover it. */
export const ONGOING_FAB_CLEARANCE = BUTTON + GAP

// ── The card ─────────────────────────────────────────────────────────────────

function OngoingCard({ trips, onClose }: { trips: TripSummary[]; onClose: () => void }) {
    return (
        <Box sx={{ color: colors.primaryBlack }}>
            {/* Title strip — same anatomy as a boarding pass's: icon + caps */}
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    minHeight: 34,
                    paddingLeft: 1.5,
                    paddingRight: 0.5,
                    backgroundColor: ONGOING_STRIP,
                    borderBottom: `1px solid ${colors.primaryBlack}`,
                }}>
                <Typography
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        fontSize: 10.5,
                        fontWeight: 800,
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                    }}>
                    <IconTicket size={13} stroke={2.5} />
                    Ongoing{trips.length > 1 ? ` · ${trips.length}` : ''}
                </Typography>
                <Box
                    component="button"
                    type="button"
                    onClick={onClose}
                    aria-label="Close ongoing trips"
                    sx={{
                        width: 34,
                        height: 34,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 0,
                        border: 'none',
                        background: 'none',
                        color: colors.primaryBlack,
                        cursor: 'pointer',
                        transition: 'opacity 0.1s',
                        '&:active': { opacity: 0.55 },
                    }}>
                    <IconX size={16} stroke={2.5} />
                </Box>
            </Box>

            {trips.map((trip, i) => (
                <OngoingRow key={trip.id} trip={trip} last={i === trips.length - 1} />
            ))}
        </Box>
    )
}

function OngoingRow({ trip, last }: { trip: TripSummary; last: boolean }) {
    const stats = trip.stats
    const count = stats?.expenseCount ?? 0
    const reportedAt = stats?.latestExpense?.reportedAt
    const sub = [
        `${count} ${count === 1 ? 'expense' : 'expenses'}`,
        reportedAt ? formatRelativeTime(reportedAt) : null,
    ]
        .filter(Boolean)
        .join(' · ')

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                paddingY: 0.75,
                paddingRight: 1,
                borderBottom: last ? 'none' : `1px dashed ${colors.primaryBlack}59`,
            }}>
            <Box
                component={Link}
                href={`/gustavo/trips/${trip.slug}/expenses`}
                sx={{
                    ...pressRowSx,
                    flex: 1,
                    minWidth: 0,
                    alignSelf: 'stretch',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: '2px',
                    paddingLeft: 1.5,
                    paddingY: 0.5,
                    borderRadius: '6px',
                    color: colors.primaryBlack,
                    textDecoration: 'none',
                }}>
                <Typography
                    sx={{
                        fontFamily: 'var(--font-serif)',
                        fontSize: 15,
                        fontWeight: 700,
                        lineHeight: 1.2,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}>
                    {trip.name}
                </Typography>
                <Typography
                    sx={{
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                        opacity: 0.65,
                        whiteSpace: 'nowrap',
                    }}>
                    {sub}
                </Typography>
            </Box>
            {canAddExpense(trip.userRole) && (
                <Box
                    component={Link}
                    href={`/gustavo/trips/${trip.slug}/expenses/new`}
                    aria-label={`Add expense to ${trip.name}`}
                    sx={{
                        ...hardShadow,
                        ...pressShadowSx,
                        width: 34,
                        height: 34,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '8px',
                        backgroundColor: colors.primaryYellow,
                        color: colors.primaryBlack,
                    }}>
                    <IconPlus size={18} stroke={2.5} />
                </Box>
            )}
        </Box>
    )
}
