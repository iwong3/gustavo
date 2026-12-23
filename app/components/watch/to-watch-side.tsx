'use client'

/** The To watch side: what you're in the middle of, then the list. */
import { Box } from '@mui/material'
import { IconAdjustmentsHorizontal, IconCheck } from '@tabler/icons-react'
import { memo, useCallback, useState } from 'react'

import { colors } from '@/lib/colors'
import { filterToWatch, genresOf, isToWatch, isWatching, kindText, lengthText } from '@/lib/watch/list'
import { nextEpisode, tapEpisode, watchedInSeason, withProgress, withStatus } from '@/lib/watch/progress'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import {
    Chip, DetailsWithScores, EmptyNote, HAIRLINE, LIST_TINT, Scores, SectionHead, StubButton, Ticket, ticketListSx, ticketPanelSx,
} from './watch-bits'
import { useWatchViewStore } from './watch-view-store'
import { WhenWatched } from './when-watched'

type OnUpdate = (item: WatchItem, state: WatchState) => void

type RowActions = {
    /** Open this title's date panel (null = close). */
    onPick: (slug: string | null) => void
    onWatched: (item: WatchItem, date: string | null) => void
}

/** One you're watching: where you are, and a one-tap "seen the next one". */
function WatchingRow({ item, onUpdate, picking, onPick, onWatched }: RowActions & {
    item: WatchItem
    /** Missing = just looking at this list. */
    onUpdate?: OnUpdate
    picking: boolean
}) {
    const { title, progress } = item
    const titleHref = useTitleHref()
    const next = nextEpisode(title.seasons, progress)
    // The season you're in — or, caught up, the last one
    const at = next ?? progress
    const season = title.seasons.find((s) => s.number === at?.season)
    const seen = season ? watchedInSeason(season, progress) : 0
    const caughtUp = !!progress && !next
    const where = caughtUp ? 'All caught up' : season ? `S${season.number} · ${seen} of ${season.episodes}` : kindText(title.mediaType)

    return (
        <Ticket
            href={titleHref(item.slug)}
            title={title}
            stub={
                onUpdate && (
                    <StubButton
                        on
                        label={next ? `Watched season ${next.season}, episode ${next.episode} of ${title.title}` : `Mark ${title.title} watched`}
                        expanded={next ? undefined : picking}
                        onClick={() =>
                            next
                                ? onUpdate(item, withProgress(item, tapEpisode(item.progress, next.season, next.episode), localDateString()))
                                : onPick(picking ? null : item.slug)
                        }>
                        <IconCheck size={20} stroke={2.2} />
                        {next ? `E${next.episode}` : 'Finished'}
                    </StubButton>
                )
            }
            below={<WhenPanel item={item} open={picking} onPick={onPick} onWatched={onWatched} />}>
            <DetailsWithScores title={title}>{season ? where : [where, title.providers[0]].filter(Boolean).join(' · ')}</DetailsWithScores>
            {season && (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 7 }}>
                    <Box sx={{ flex: 1, height: 7, boxSizing: 'border-box', border: HAIRLINE, backgroundColor: colors.secondaryYellow }}>
                        <Box
                            style={{ width: `${caughtUp ? 100 : (seen / season.episodes) * 100}%` }}
                            sx={{ height: '100%', backgroundColor: LIST_TINT, transition: 'width 0.25s ease-out' }}
                        />
                    </Box>
                    {title.providers[0] && <Box sx={{ fontSize: 12, color: colors.primaryBrown, whiteSpace: 'nowrap' }}>{title.providers[0]}</Box>}
                </Box>
            )}
        </Ticket>
    )
}

function WatchingNow({ items, onUpdate, picking, onPick, onWatched }: RowActions & {
    items: WatchItem[]
    onUpdate?: OnUpdate
    picking: string | null
}) {
    return (
        <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            <SectionHead title="Watching now" />
            <Box sx={ticketListSx}>
                {items.map((item) => (
                    <WatchingRow
                        key={item.slug}
                        item={item}
                        onUpdate={onUpdate}
                        picking={picking === item.slug}
                        onPick={onPick}
                        onWatched={onWatched}
                    />
                ))}
            </Box>
        </Box>
    )
}

/** Opens under a ticket whose stub was tapped: the second tap that counts. */
function WhenPanel({ item, open, onPick, onWatched }: RowActions & { item: WatchItem; open: boolean }) {
    return (
        <AnimatedHeight>
            {open && (
                <Box sx={ticketPanelSx}>
                    <WhenWatched onCancel={() => onPick(null)} onConfirm={(date) => onWatched(item, date)} />
                </Box>
            )}
        </AnimatedHeight>
    )
}

export const ToWatchRow = memo(function ToWatchRow({ item, canEdit, picking, fresh, onPick, onWatched }: RowActions & {
    item: WatchItem
    canEdit: boolean
    /** Its date panel is open. */
    picking: boolean
    /** Just added. */
    fresh: boolean
}) {
    const { title } = item
    const meta = [kindText(title.mediaType), title.year, lengthText(title)].filter(Boolean).join(' · ')
    const where = [title.genres[0], title.providers[0]].filter(Boolean).join(' · ')
    const href = useTitleHref()(item.slug)
    return (
        <Ticket
            href={href}
            title={title}
            fresh={fresh}
            stub={
                canEdit && (
                    <StubButton
                        on={picking}
                        label={`Mark ${title.title} watched`}
                        expanded={picking}
                        onClick={() => onPick(picking ? null : item.slug)}>
                        <IconCheck size={22} />
                    </StubButton>
                )
            }
            below={<WhenPanel item={item} open={picking} onPick={onPick} onWatched={onWatched} />}>
            <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
            {where && <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{where}</Box>}
            <Scores title={title} />
        </Ticket>
    )
})

const MIN_RATINGS = [0, 7, 8, 9]
const chipRowSx = { display: 'flex', gap: 0.75, flexWrap: 'wrap' } as const

function FilterPanel({ genres }: { genres: string[] }) {
    const { minImdb, genre } = useWatchViewStore((s) => s.toWatch)
    const set = useWatchViewStore((s) => s.setToWatch)
    const labelSx = { fontSize: 13, fontWeight: 700 } as const
    return (
        <Box sx={{ paddingTop: 1.25, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box role="group" aria-label="IMDb rating" sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={labelSx}>IMDb rating</Box>
                <Box sx={chipRowSx}>
                    {MIN_RATINGS.map((n) => (
                        <Chip key={n} on={minImdb === n} onClick={() => set({ minImdb: n })}>
                            {n ? `${n}+` : 'Any'}
                        </Chip>
                    ))}
                </Box>
            </Box>
            <Box role="group" aria-label="Genre" sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                <Box sx={labelSx}>Genre</Box>
                <Box sx={chipRowSx}>
                    <Chip on={!genre} onClick={() => set({ genre: null })}>
                        Any
                    </Chip>
                    {genres.map((g) => (
                        <Chip key={g} on={genre === g} onClick={() => set({ genre: g })}>
                            {g}
                        </Chip>
                    ))}
                </Box>
            </Box>
        </Box>
    )
}

export function ToWatchSide({ items, onUpdate, defaultFiltersOpen = false }: {
    items: WatchItem[]
    /** Missing = just looking at this list. */
    onUpdate?: OnUpdate
    /** Gallery only. */
    defaultFiltersOpen?: boolean
}) {
    const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen)
    const filters = useWatchViewStore((s) => s.toWatch)
    const setFilters = useWatchViewStore((s) => s.setToWatch)
    const fresh = useWatchViewStore((s) => s.fresh)
    const [picking, setPicking] = useState<string | null>(null)
    const titleHref = useTitleHref()

    const watching = items.filter(isWatching)
    const saved = items.filter(isToWatch)
    const shown = filterToWatch(saved, filters)
    const visible = shown.slice(0, useProgressiveCount(shown.length))
    const active = Number(filters.minImdb > 0) + Number(filters.genre !== null)
    // Keep a chosen genre listed even after its last title leaves the list
    const genres = genresOf(saved)
    if (filters.genre && !genres.includes(filters.genre)) genres.push(filters.genre)

    const onPointerDown = usePressPrefetch(shown[0] && titleHref(shown[0].slug))
    const onWatched = useCallback(
        (item: WatchItem, date: string | null) => {
            setPicking(null)
            onUpdate?.(item, withStatus(item, 'watched', date))
        },
        [onUpdate]
    )

    return (
        <>
            {watching.length > 0 && (
                <WatchingNow items={watching} onUpdate={onUpdate} picking={picking} onPick={setPicking} onWatched={onWatched} />
            )}
            {saved.length === 0 ? (
                watching.length === 0 && <EmptyNote>Nothing saved yet</EmptyNote>
            ) : (
                <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                    <SectionHead title="Up next" right={`${shown.length} title${shown.length === 1 ? '' : 's'}`} />
                    <Box>
                        <Box sx={{ display: 'flex', gap: 0.75 }}>
                            <Chip on={!filters.kind} onClick={() => setFilters({ kind: null })}>All</Chip>
                            <Chip on={filters.kind === 'movie'} onClick={() => setFilters({ kind: 'movie' })}>Movies</Chip>
                            <Chip on={filters.kind === 'tv'} onClick={() => setFilters({ kind: 'tv' })}>TV</Chip>
                            <Box sx={{ flex: 1 }} />
                            <Chip on={active > 0} onClick={() => setFiltersOpen((o) => !o)}>
                                <IconAdjustmentsHorizontal size={16} />
                                {active ? `Filters · ${active}` : 'Filters'}
                            </Chip>
                        </Box>
                        <AnimatedHeight>{filtersOpen && <FilterPanel genres={genres} />}</AnimatedHeight>
                    </Box>
                    {shown.length === 0 ? (
                        <EmptyNote>Nothing matches these filters</EmptyNote>
                    ) : (
                        <Box onPointerDown={onPointerDown} sx={ticketListSx}>
                            {visible.map((item) => (
                                <ToWatchRow
                                    key={item.slug}
                                    item={item}
                                    canEdit={!!onUpdate}
                                    picking={picking === item.slug}
                                    fresh={fresh === item.slug}
                                    onPick={setPicking}
                                    onWatched={onWatched}
                                />
                            ))}
                        </Box>
                    )}
                </Box>
            )}
        </>
    )
}
