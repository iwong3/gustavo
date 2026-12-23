'use client'

/** The Watched side: ticket stubs by month. */
import { Box } from '@mui/material'
import Link from 'next/link'
import { memo } from 'react'

import { cardSx, colors, pressShadowSx, watchColors } from '@/lib/colors'
import { filterWatched, groupByMonth, kindText, lengthText } from '@/lib/watch/list'
import type { WatchItem, WatchPerson, WatchRating } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { Chip, EmptyNote, PeopleRatings, Poster, RATING_LABELS, RatingIcon, SectionHead } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "December", or "December 2025" for another year. key = YYYY-MM. */
function monthTitle(key: string): string {
    if (!key) return 'Some time ago'
    const [year, month] = key.split('-')
    const name = MONTHS[Number(month) - 1]
    return year === localDateString().slice(0, 4) ? name : `${name} ${year}`
}

export const TicketStub = memo(function TicketStub({ item, people }: {
    item: WatchItem
    /** Whose ratings to show, by icon; null = the list is only yours. */
    people: WatchPerson[] | null
}) {
    const { title, rating, watchedOn } = item
    const href = useTitleHref()(item.slug)
    const [, month, day] = watchedOn?.split('-').map(Number) ?? []
    const meta = [kindText(title.mediaType), title.mediaType === 'movie' ? title.year : lengthText(title)]
        .filter(Boolean)
        .join(' · ')
    return (
        <Box
            component={Link}
            href={href}
            prefetch={false}
            data-href={href}
            sx={{ ...cardSx, ...pressShadowSx, display: 'flex', color: 'inherit', textDecoration: 'none' }}>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', gap: 1.5, padding: 1.25 }}>
                <Poster title={title} width={46} />
                <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0.5 }}>
                    <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>{title.title}</Box>
                    <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
                    {people && item.ratings.length > 0 && (
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', minHeight: 22 }}>
                            <PeopleRatings people={people} ratings={item.ratings} size={22} />
                        </Box>
                    )}
                    {!people && rating && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: 22, fontSize: 12, fontWeight: 500 }}>
                            <RatingIcon rating={rating} size={17} />
                            {RATING_LABELS[rating]}
                        </Box>
                    )}
                </Box>
            </Box>
            {watchedOn && (
                <Box
                    sx={{
                        width: 62,
                        flexShrink: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderLeft: `2px dashed ${colors.primaryBlack}`,
                        borderRadius: '0 3px 3px 0',
                        backgroundColor: watchColors.tint,
                    }}>
                    <Box component="span" sx={{ fontSize: 12, fontWeight: 500 }}>{MONTHS[month - 1].slice(0, 3)}</Box>
                    <Box component="span" sx={{ fontSize: 24, fontWeight: 900, lineHeight: 1.05 }}>{day}</Box>
                </Box>
            )}
        </Box>
    )
})

// Best first, as you'd look for them
const RATING_CHIPS: WatchRating[] = ['two_up', 'up', 'down']

export function WatchedSide({ items, people }: { items: WatchItem[]; people: WatchPerson[] | null }) {
    const titleHref = useTitleHref()
    const filters = useWatchViewStore((s) => s.watched)
    const setFilters = useWatchViewStore((s) => s.setWatched)
    const watched = items.filter((i) => i.status === 'watched')
    const shown = filterWatched(watched, filters)
    const groups = groupByMonth(shown)
    const limit = useProgressiveCount(shown.length)
    const first = groups[0]?.items[0]
    const onPointerDown = usePressPrefetch(first && titleHref(first.slug))

    if (watched.length === 0) return <EmptyNote>Nothing watched yet</EmptyNote>

    return (
        <>
            <Box sx={{ display: 'flex', gap: 0.75 }}>
                <Chip on={!filters.rating} onClick={() => setFilters({ rating: null })}>All</Chip>
                {RATING_CHIPS.map((r) => (
                    <Chip key={r} on={filters.rating === r} label={RATING_LABELS[r]} onClick={() => setFilters({ rating: filters.rating === r ? null : r })}>
                        <RatingIcon rating={r} size={17} fill={colors.primaryWhite} />
                    </Chip>
                ))}
                <Box sx={{ flex: 1 }} />
                {(['movie', 'tv'] as const).map((k) => (
                    <Chip key={k} on={filters.kind === k} onClick={() => setFilters({ kind: filters.kind === k ? null : k })}>
                        {k === 'movie' ? 'Movies' : 'TV'}
                    </Chip>
                ))}
            </Box>
            {shown.length === 0 && <EmptyNote>Nothing matches these filters</EmptyNote>}
            {groups.map((g, i) => {
                // `limit` counts rows across months
                const before = groups.slice(0, i).reduce((n, x) => n + x.items.length, 0)
                const rows = g.items.slice(0, Math.max(0, limit - before))
                if (rows.length === 0) return null
                return (
                    <Box key={g.key} component="section" onPointerDown={onPointerDown} sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        <SectionHead title={monthTitle(g.key)} right={`${g.items.length} watched`} />
                        {rows.map((item) => (
                            <TicketStub key={item.slug} item={item} people={people} />
                        ))}
                    </Box>
                )
            })}
        </>
    )
}
