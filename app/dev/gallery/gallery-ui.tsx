'use client'

/** Shared UI for the dev component gallery — labeled specimens on a phone-width canvas. */
import Link from 'next/link'
import { Box, Typography } from '@mui/material'
import { IconArrowLeft } from '@tabler/icons-react'

import { colors, cardSx, hardShadow } from '@/lib/colors'

/** Sections shown on the gallery index. Add an entry when adding a section page. */
export const sections = [
    { slug: 'home', title: 'Home', description: 'Board + Add expense stub, Latest deck, workouts, weight, daily supplement stack' },
    { slug: 'header', title: 'Header', description: 'Trip name fitting, pull-to-refresh' },
    { slug: 'dock', title: 'Bottom dock', description: 'Tab bar — sliding active pill (tap to animate), 4 to 6 tabs; the update pill' },
    { slug: 'trips', title: 'Trips', description: 'Boarding-pass trip cards — upcoming, travelling, complete' },
    { slug: 'receipts', title: 'Receipts', description: 'Expense rows, date group headers' },
    { slug: 'refine', title: 'Refine', description: 'Expense filter/sort panel — sort glyphs, collapsing facet cards' },
    { slug: 'expense-detail', title: 'Expense detail', description: 'Receipt, map + place chips, trip-context tiles' },
    { slug: 'debt', title: 'Debt', description: 'Balance cards, settlement cards' },
    { slug: 'insights', title: 'Insights', description: 'My Spend chart + share list' },
    { slug: 'forms', title: 'Forms', description: 'Page-style forms (expense, trip, workout, routine) + delete dialogs — quick-switch to compare' },
    { slug: 'activity', title: 'Activity', description: 'Audit-log rows — diffs, participant lifecycle, restores' },
    { slug: 'loading', title: 'Loading skeletons', description: 'Every page skeleton (trips, health hub, workouts) — compare with the loaded pages' },
    { slug: 'supplements', title: 'Supplements', description: 'Today tiles with Day X, calendar + stack-change badges, day panel, 1am state' },
    { slug: 'health', title: 'Health', description: 'Workout detail page; training grid — 14-day log, freshness dials, empty states' },
    { slug: 'settings', title: 'Settings', description: 'Settings page, Your icon form, People, Categories tiles + edit form' },
    { slug: 'watch', title: 'Watch', description: 'To watch + Watched sides, rating bar, search results, show and movie pages, skeletons' },
    { slug: 'games', title: 'Games', description: 'Games page card; launch Fleetfall full screen (real localStorage save)' },
] as const

const PHONE_WIDTH = 390

/** Gus avatar button — links home, the way back into the app from the gallery. */
export function GusMenuButton() {
    return (
        <Box
            component={Link}
            href="/gustavo"
            sx={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                overflow: 'hidden',
                cursor: 'pointer',
                flexShrink: 0,
                ...hardShadow,
                '&:active': { boxShadow: 'none', transform: 'translate(1px, 1px)' },
                transition: 'transform 0.1s, box-shadow 0.1s',
            }}>
            <img
                src="/gus-fring.png"
                alt="Back to the app"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
        </Box>
    )
}

export function GalleryPage({
    title,
    children,
}: {
    title: string
    children: React.ReactNode
}) {
    return (
        <Box sx={{ minHeight: '100vh', backgroundColor: colors.secondaryYellow, pb: 8 }}>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 2,
                    py: 1.5,
                    backgroundColor: colors.primaryYellow,
                    borderBottom: `2px solid ${colors.primaryBlack}`,
                }}>
                <GusMenuButton />
                <Link href="/dev/gallery" style={{ display: 'flex', color: colors.primaryBlack }}>
                    <IconArrowLeft size={20} />
                </Link>
                <Typography sx={{ fontSize: 16, fontWeight: 700 }}>
                    Gallery / {title}
                </Typography>
                <Typography sx={{ fontSize: 11, color: 'text.secondary', ml: 'auto' }}>
                    dev only
                </Typography>
            </Box>
            <Box sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 3 }}>
                {children}
            </Box>
        </Box>
    )
}

/**
 * A group of related specimens laid out side by side (wraps on narrow screens),
 * so variants can be compared directly.
 */
export function SpecimenGroup({
    title,
    children,
}: {
    title: string
    children: React.ReactNode
}) {
    return (
        <Box>
            <Typography sx={{ fontSize: 14, fontWeight: 700, mb: 1 }}>{title}</Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-start' }}>
                {children}
            </Box>
        </Box>
    )
}

/** One labeled component state, rendered at phone width by default. */
export function Specimen({
    label,
    width = PHONE_WIDTH,
    children,
}: {
    label: string
    width?: number
    children: React.ReactNode
}) {
    return (
        <Box sx={{ width, maxWidth: '100%' }}>
            <Typography
                sx={{
                    fontSize: 11,
                    fontFamily: 'monospace',
                    color: 'text.secondary',
                    mb: 0.5,
                }}>
                {label}
            </Typography>
            <Box
                sx={{
                    ...cardSx,
                    boxShadow: 'none',
                    borderStyle: 'dashed',
                    p: 1,
                    backgroundColor: colors.primaryWhite,
                }}>
                {children}
            </Box>
        </Box>
    )
}
