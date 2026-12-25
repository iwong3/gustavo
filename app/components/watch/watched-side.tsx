'use client'

/** The Watched side: movies or TV, by month, or in one list when sorted another way. */
import { Box } from '@mui/material'
import { memo } from 'react'

import { colors } from '@/lib/colors'
import { dayText, filterWatched, groupByMonth, kindText, partSeenText, seasonsText, sortWatched, watchedKind, yearsText } from '@/lib/watch/list'
import type { WatchItem, WatchPerson } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { smallPlaqueSx } from './sign-line'
import { EmptyNote, PeopleStickers, RATING_LABELS, RatingIcon, RatingsLine, SectionHead, Ticket, ticketListSx } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'
import { WatchedFilterLine } from './watch-refine'
import { WatchedKindSwitch } from './watched-kind-switch'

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

/** The day it was watched, on a little red plaque: "Thu 3" under its month's
 *  name, else the full date. */
function DatePlaque({ date, inMonth }: { date: string; inMonth: boolean }) {
    const day = new Date(`${date}T12:00:00`)
    return (
        <Box
            sx={{
                ...smallPlaqueSx,
                padding: '2px 10px',
                // Taller than the name beside it, without making the row taller
                marginY: '-2px',
                fontSize: 12,
                lineHeight: '18px',
            }}>
            {inMonth ? <>{day.toLocaleDateString('en-US', { weekday: 'short' })} <b>{day.getDate()}</b></> : dayText(date, localDateString())}
        </Box>
    )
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
        <Ticket href={href} title={title} aside={watchedOn && <DatePlaque date={watchedOn} inMonth={inMonth} />}>
            <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
            <RatingsLine title={title}>{rated && <Rated item={item} people={people} />}</RatingsLine>
        </Ticket>
    )
})

export function WatchedSide({ items, people }: { items: WatchItem[]; people: WatchPerson[] | null }) {
    const titleHref = useTitleHref()
    const filters = useWatchViewStore((s) => s.watched)
    const setWatched = useWatchViewStore((s) => s.setWatched)
    const { sort, dir, ratings } = filters
    const watched = items.filter((i) => i.status === 'watched')
    const kind = watchedKind(watched, filters.kind)
    const total = filterWatched(watched, { kind, ratings: [] }).length
    const shown = filterWatched(watched, { kind, ratings })
    // Months only make sense by date; anything else is one list
    const groups = sort === 'date' ? groupByMonth(shown, dir) : [{ key: null, items: sortWatched(shown, sort, dir) }]
    const limit = useProgressiveCount(shown.length)
    const first = groups[0]?.items[0]
    const onPointerDown = usePressPrefetch(first && titleHref(first.slug))

    if (watched.length === 0) return <EmptyNote>Nothing watched yet</EmptyNote>

    return (
        <Box>
            <Box sx={{ marginBottom: 2 }}>
                <WatchedKindSwitch kind={kind} onPick={(picked) => setWatched({ kind: picked })} />
            </Box>
            <WatchedFilterLine count={shown.length} total={total} />
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {shown.length === 0 && (
                    <EmptyNote>{total > 0 ? 'Nothing matches these filters' : `No ${kind === 'tv' ? 'shows' : 'movies'} watched yet`}</EmptyNote>
                )}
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
            </Box>
        </Box>
    )
}
