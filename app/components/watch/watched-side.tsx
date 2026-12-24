'use client'

/** The Watched side: by month, or in one list when sorted another way. */
import { Box, Menu, MenuItem } from '@mui/material'
import { IconArrowsSort, IconCheck, IconChevronDown } from '@tabler/icons-react'
import { memo, useState } from 'react'

import { colors } from '@/lib/colors'
import { filterWatched, groupByMonth, kindText, partSeenText, seasonsText, sortWatched, WATCHED_SORTS, type WatchedSort, yearsText } from '@/lib/watch/list'
import type { WatchItem, WatchPerson, WatchRating } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { dayText } from './search-results'
import { Chip, EmptyNote, PeopleStickers, RATING_LABELS, RatingIcon, RatingsLine, SectionHead, Ticket, ticketListSx } from './watch-bits'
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

/** "Thu 3", under its month's name. */
function MonthDay({ date }: { date: string }) {
    const day = new Date(`${date}T12:00:00`)
    return <>{day.toLocaleDateString('en-US', { weekday: 'short' })} <b>{day.getDate()}</b></>
}

const WatchedRow = memo(function WatchedRow({ item, people, inMonth }: {
    item: WatchItem
    /** Whose ratings to show, by icon; null = the list is only yours. */
    people: WatchPerson[] | null
    /** Under a month's name, so the date is just the day. */
    inMonth: boolean
}) {
    const { title, rating, watchedOn } = item
    const href = useTitleHref()(item.slug)
    const meta = [yearsText(title), partSeenText(item) ?? seasonsText(title)].filter(Boolean).join(' · ') || kindText(title.mediaType)
    const rated = people ? item.ratings.length > 0 : rating
    return (
        <Ticket href={href} title={title} aside={watchedOn && (inMonth ? <MonthDay date={watchedOn} /> : dayText(watchedOn))}>
            <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
            <RatingsLine title={title}>{rated && <Rated item={item} people={people} />}</RatingsLine>
        </Ticket>
    )
})

const SORT_LABELS: Record<WatchedSort, string> = {
    date: 'Date watched',
    title: 'Title A–Z',
    imdb: 'IMDb rating',
    rt: 'Rotten Tomatoes',
    year: 'Release year',
}

function SortMenu({ sort, onChange }: { sort: WatchedSort; onChange: (sort: WatchedSort) => void }) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)
    return (
        <>
            <Chip on={sort !== 'date'} label={`Sort: ${SORT_LABELS[sort]}`} onClick={(e) => setAnchor(e.currentTarget)}>
                <IconArrowsSort size={16} />
                {SORT_LABELS[sort]}
                <IconChevronDown size={14} />
            </Chip>
            <Menu
                anchorEl={anchor}
                open={!!anchor}
                onClose={() => setAnchor(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
                slotProps={{
                    list: { 'aria-label': 'Sort by', 'sx': { padding: 0 } },
                    paper: {
                        sx: {
                            marginTop: '6px',
                            minWidth: 190,
                            border: `1px solid ${colors.primaryBlack}`,
                            borderRadius: '4px',
                            boxShadow: `3px 3px 0px ${colors.primaryBlack}`,
                            backgroundColor: colors.primaryWhite,
                        },
                    },
                }}>
                {WATCHED_SORTS.map((s) => (
                    <MenuItem
                        key={s}
                        selected={s === sort}
                        onClick={() => {
                            onChange(s)
                            setAnchor(null)
                        }}
                        sx={{
                            'minHeight': 44,
                            'justifyContent': 'space-between',
                            'gap': 2,
                            'fontSize': 14,
                            'fontWeight': s === sort ? 700 : 500,
                            '&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible, &:active': { backgroundColor: colors.primaryYellow },
                        }}>
                        {SORT_LABELS[s]}
                        {s === sort && <IconCheck size={17} />}
                    </MenuItem>
                ))}
            </Menu>
        </>
    )
}

// Best first, as you'd look for them
const RATING_CHIPS: WatchRating[] = ['two_up', 'up', 'down']

export function WatchedSide({ items, people }: { items: WatchItem[]; people: WatchPerson[] | null }) {
    const titleHref = useTitleHref()
    const filters = useWatchViewStore((s) => s.watched)
    const setFilters = useWatchViewStore((s) => s.setWatched)
    const { sort } = filters
    const watched = items.filter((i) => i.status === 'watched')
    const shown = filterWatched(watched, filters)
    // Months only make sense by date; anything else is one list
    const groups = sort === 'date' ? groupByMonth(shown) : [{ key: null, items: sortWatched(shown, sort) }]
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
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <Box sx={{ fontSize: 13, color: colors.primaryBrown }}>{shown.length} watched</Box>
                <SortMenu sort={sort} onChange={(s) => setFilters({ sort: s })} />
            </Box>
            {shown.length === 0 && <EmptyNote>Nothing matches these filters</EmptyNote>}
            {groups.map((g, i) => {
                // `limit` counts rows across months
                const before = groups.slice(0, i).reduce((n, x) => n + x.items.length, 0)
                const rows = g.items.slice(0, Math.max(0, limit - before))
                if (rows.length === 0) return null
                return (
                    <Box key={g.key ?? 'all'} component="section" onPointerDown={onPointerDown} sx={ticketListSx}>
                        {g.key !== null && <SectionHead title={monthTitle(g.key)} right={`${g.items.length} watched`} />}
                        {rows.map((item) => <WatchedRow key={item.slug} item={item} people={people} inMonth={g.key !== null} />)}
                    </Box>
                )
            })}
        </>
    )
}
