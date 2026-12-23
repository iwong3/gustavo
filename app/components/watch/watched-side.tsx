'use client'

/** The Watched side: by month, each title beside its frame of film. */
import { Box } from '@mui/material'
import Link from 'next/link'
import { memo } from 'react'

import { cardSx, colors, pressShadowSx, watchColors } from '@/lib/colors'
import { filterWatched, groupByMonth, kindText, partSeenText, seasonsText, yearsText } from '@/lib/watch/list'
import type { WatchItem, WatchPerson, WatchRating } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { Chip, EmptyNote, HAIRLINE, PeopleStickers, Poster, RATING_LABELS, RatingIcon, RatingsLine, SectionHead } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "December", or "December 2025" for another year. key = YYYY-MM. */
function monthTitle(key: string): string {
    if (!key) return 'No date'
    const [year, month] = key.split('-')
    const name = MONTHS[Number(month) - 1]
    return year === localDateString().slice(0, 4) ? name : `${name} ${year}`
}

/** Everyone's ratings; on a list that's only yours, just the thumb. */
function Rated({ item, people }: { item: WatchItem; people: WatchPerson[] | null }) {
    if (people) return <PeopleStickers people={people} ratings={item.ratings} />
    if (!item.rating) return null
    return <Box role="img" aria-label={RATING_LABELS[item.rating]} sx={{ display: 'flex' }}><RatingIcon rating={item.rating} size={17} /></Box>
}

const HOLES = `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='7' height='15'><rect y='4' width='7' height='7' rx='2' fill='${colors.secondaryYellow}'/></svg>`
)}")`
/** `round` fits whole holes to any row's height. */
const holesSx = { width: 7, alignSelf: 'stretch', backgroundImage: HOLES, backgroundRepeat: 'no-repeat round' } as const

/** A frame of film, and what it was. */
const WatchedRow = memo(function WatchedRow({ item, people }: {
    item: WatchItem
    /** Whose ratings to show, by icon; null = the list is only yours. */
    people: WatchPerson[] | null
}) {
    const { title, rating, watchedOn } = item
    const href = useTitleHref()(item.slug)
    const day = watchedOn && new Date(`${watchedOn}T12:00:00`)
    const meta = [yearsText(title), partSeenText(item) ?? seasonsText(title)].filter(Boolean).join(' · ') || kindText(title.mediaType)
    const rated = people ? item.ratings.length > 0 : rating
    return (
        <Box
            component={Link}
            href={href}
            prefetch={false}
            data-href={href}
            sx={{ ...cardSx, ...pressShadowSx, overflow: 'hidden', display: 'flex', color: 'inherit', textDecoration: 'none' }}>
            <Box sx={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: '4px', paddingX: '4px', borderRight: HAIRLINE, backgroundColor: watchColors.film }}>
                <Box sx={holesSx} />
                <Box sx={{ paddingY: '4px' }}><Poster title={title} width={46} /></Box>
                <Box sx={holesSx} />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0.5, padding: '4px 12px' }}>
                <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
                    <Box sx={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{title.title}</Box>
                    {day && (
                        <Box sx={{ fontSize: 13, whiteSpace: 'nowrap' }}>
                            {day.toLocaleDateString('en-US', { weekday: 'short' })} <b>{day.getDate()}</b>
                        </Box>
                    )}
                </Box>
                <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
                <RatingsLine title={title}>{rated && <Rated item={item} people={people} />}</RatingsLine>
            </Box>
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
                        {rows.map((item) => <WatchedRow key={item.slug} item={item} people={people} />)}
                    </Box>
                )
            })}
        </>
    )
}
