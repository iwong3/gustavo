'use client'

/** The To watch side: what you're in the middle of, then the list. */
import { Box } from '@mui/material'
import { IconAdjustmentsHorizontal, IconCheck } from '@tabler/icons-react'
import Link from 'next/link'
import { memo, useCallback, useState } from 'react'

import { cardSx, colors, pressIconSx, pressRowSx, watchColors } from '@/lib/colors'
import { filterToWatch, genresOf, kindText, lengthText } from '@/lib/watch/list'
import { nextEpisode, watchedInSeason, withProgress, withStatus } from '@/lib/watch/progress'
import { titleSlug } from '@/lib/watch/state'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { localDateString } from 'utils/time'

import { Chip, EmptyNote, HAIRLINE, listCardSx, plainButtonSx, Poster, Scores, SectionHead } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'

const titleHref = (item: WatchItem) => `/gustavo/watch/${titleSlug(item.title)}`

type OnUpdate = (item: WatchItem, state: WatchState) => void

/** One you're watching: where you are, and a one-tap "seen the next one". */
function WatchingCard({ item, onUpdate }: { item: WatchItem; onUpdate: OnUpdate }) {
    const { title, progress } = item
    const next = nextEpisode(title.seasons, progress)
    // The season you're in — or, caught up, the last one
    const at = next ?? progress
    const season = title.seasons.find((s) => s.number === at?.season)
    const seen = season ? watchedInSeason(season, progress) : 0
    const caughtUp = title.mediaType === 'tv' && !!progress && !next
    const where = caughtUp ? 'All caught up' : season ? `S${season.number} · ${seen} of ${season.episodes}` : kindText(title.mediaType)

    const advance = () => {
        const today = localDateString()
        onUpdate(item, next ? withProgress(item, next, today) : withStatus(item, 'watched', today))
    }
    return (
        <Box sx={{ ...cardSx, padding: 1, display: 'flex', flexDirection: 'column', gap: 1, height: '100%', boxSizing: 'border-box' }}>
            <Box
                component={Link}
                href={titleHref(item)}
                sx={{ display: 'flex', gap: 1.25, flex: 1, color: 'inherit', textDecoration: 'none' }}>
                <Poster title={title} width={54} />
                <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 0.5 }}>
                    <Box>
                        <Box
                            sx={{
                                fontSize: 15,
                                fontWeight: 700,
                                lineHeight: 1.2,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden',
                            }}>
                            {title.title}
                        </Box>
                        {title.providers[0] && (
                            <Box sx={{ fontSize: 12, color: colors.primaryBrown, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {title.providers[0]}
                            </Box>
                        )}
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Box sx={{ fontSize: 12, fontWeight: 500 }}>{where}</Box>
                        {season && (
                            <Box sx={{ height: 7, boxSizing: 'border-box', border: HAIRLINE, backgroundColor: colors.secondaryYellow }}>
                                <Box
                                    style={{ width: `${caughtUp ? 100 : (seen / season.episodes) * 100}%` }}
                                    sx={{ height: '100%', backgroundColor: watchColors.tint, transition: 'width 0.25s ease-out' }}
                                />
                            </Box>
                        )}
                    </Box>
                </Box>
            </Box>
            <Box
                component="button"
                type="button"
                onClick={advance}
                aria-label={next ? `Watched season ${next.season}, episode ${next.episode} of ${title.title}` : `Mark ${title.title} watched`}
                sx={{
                    ...plainButtonSx,
                    ...pressIconSx,
                    height: 44,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.75,
                    fontSize: 13,
                    fontWeight: 700,
                    border: HAIRLINE,
                    borderRadius: '4px',
                    backgroundColor: colors.primaryYellow,
                    '&:active': { transform: 'scale(0.97)' },
                }}>
                <IconCheck size={16} stroke={2.4} />
                {next ? `Episode ${next.episode}` : 'Finished'}
            </Box>
        </Box>
    )
}

export function WatchingNow({ items, onUpdate }: { items: WatchItem[]; onUpdate: OnUpdate }) {
    return (
        <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <SectionHead title="Watching now" />
            {/* Two fit; more scroll sideways. The padding keeps shadows from being cut off */}
            <Box
                sx={{
                    'display': 'flex',
                    'gap': 1.25,
                    'marginX': -2,
                    'paddingX': 2,
                    'paddingBottom': '3px',
                    'overflowX': items.length > 2 ? 'auto' : 'visible',
                    'scrollbarWidth': 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                }}>
                {items.map((item) => (
                    <Box
                        key={titleSlug(item.title)}
                        sx={items.length > 2 ? { flex: '0 0 46%', minWidth: 0 } : { flex: 1, minWidth: 0 }}>
                        <WatchingCard item={item} onUpdate={onUpdate} />
                    </Box>
                ))}
            </Box>
        </Box>
    )
}

export const ToWatchRow = memo(function ToWatchRow({ item, onWatched }: {
    item: WatchItem
    onWatched: (item: WatchItem) => void
}) {
    const { title } = item
    const meta = [kindText(title.mediaType), title.year, lengthText(title)].filter(Boolean).join(' · ')
    const where = [title.genres[0], title.providers[0]].filter(Boolean).join(' · ')
    const href = titleHref(item)
    return (
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Box
                component={Link}
                href={href}
                prefetch={false}
                data-href={href}
                sx={{
                    ...pressRowSx,
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    padding: 1.25,
                    paddingRight: 0.5,
                    color: 'inherit',
                    textDecoration: 'none',
                }}>
                <Poster title={title} width={54} />
                <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>{title.title}</Box>
                    <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{meta}</Box>
                    {where && <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>{where}</Box>}
                    <Scores title={title} />
                </Box>
            </Box>
            <Box
                component="button"
                type="button"
                aria-label={`Mark ${title.title} watched`}
                onClick={() => onWatched(item)}
                sx={{
                    ...plainButtonSx,
                    ...pressIconSx,
                    width: 44,
                    height: 44,
                    marginRight: 0.75,
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                }}>
                <Box
                    component="span"
                    sx={{
                        width: 30,
                        height: 30,
                        boxSizing: 'border-box',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        border: HAIRLINE,
                        borderRadius: '50%',
                        backgroundColor: colors.secondaryYellow,
                    }}>
                    <IconCheck size={17} />
                </Box>
            </Box>
        </Box>
    )
})

const MIN_RATINGS = [0, 7, 8, 9]
const chipRowSx = { display: 'flex', gap: 0.75, flexWrap: 'wrap' } as const

function FilterPanel({ genres }: { genres: string[] }) {
    const { minImdb, genre } = useWatchViewStore((s) => s.toWatch)
    const set = useWatchViewStore((s) => s.setToWatch)
    const labelSx = { fontSize: 13, fontWeight: 700 } as const
    return (
        <Box sx={{ ...cardSx, padding: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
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
    onUpdate: OnUpdate
    /** Gallery only. */
    defaultFiltersOpen?: boolean
}) {
    const [filtersOpen, setFiltersOpen] = useState(defaultFiltersOpen)
    const filters = useWatchViewStore((s) => s.toWatch)
    const setFilters = useWatchViewStore((s) => s.setToWatch)

    const watching = items.filter((i) => i.status === 'watching')
    const saved = items.filter((i) => i.status === 'to_watch')
    const shown = filterToWatch(saved, filters)
    const visible = shown.slice(0, useProgressiveCount(shown.length))
    const active = Number(filters.minImdb > 0) + Number(filters.genre !== null)
    // Keep a chosen genre listed even after its last title leaves the list
    const genres = genresOf(saved)
    if (filters.genre && !genres.includes(filters.genre)) genres.push(filters.genre)

    const onPointerDown = usePressPrefetch(shown[0] && titleHref(shown[0]))
    const onWatched = useCallback(
        (item: WatchItem) => onUpdate(item, withStatus(item, 'watched', localDateString())),
        [onUpdate]
    )

    return (
        <>
            {watching.length > 0 && <WatchingNow items={watching} onUpdate={onUpdate} />}
            {saved.length === 0 ? (
                <EmptyNote>{watching.length ? 'Nothing else saved yet' : 'Nothing saved yet. Tap + to add a movie or show.'}</EmptyNote>
            ) : (
                <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                    <SectionHead title="Up next" right={`${shown.length} title${shown.length === 1 ? '' : 's'}`} />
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
                    {filtersOpen && <FilterPanel genres={genres} />}
                    {shown.length === 0 ? (
                        <EmptyNote>Nothing matches these filters</EmptyNote>
                    ) : (
                        <Box onPointerDown={onPointerDown} sx={listCardSx}>
                            {visible.map((item) => (
                                <ToWatchRow key={titleSlug(item.title)} item={item} onWatched={onWatched} />
                            ))}
                        </Box>
                    )}
                </Box>
            )}
        </>
    )
}
