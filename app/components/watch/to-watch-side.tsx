'use client'

/** The To watch side: what you're in the middle of, then the list. */
import { Box } from '@mui/material'
import { IconAdjustmentsHorizontal, IconCheck } from '@tabler/icons-react'
import Link from 'next/link'
import { memo, useCallback, useState } from 'react'

import { colors, hardShadow, pressIconSx, pressRowSx, pressShadowSx, watchColors } from '@/lib/colors'
import { filterToWatch, genresOf, isToWatch, isWatching, kindText, lengthText } from '@/lib/watch/list'
import { nextEpisode, watchedInSeason, withProgress, withStatus } from '@/lib/watch/progress'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { Chip, EmptyNote, flatListSx, HAIRLINE, plainButtonSx, Poster, Scores, SectionHead } from './watch-bits'
import { useWatchViewStore } from './watch-view-store'
import { WhenWatched } from './when-watched'

type OnUpdate = (item: WatchItem, state: WatchState) => void

type RowActions = {
    /** Open this title's date panel (null = close). */
    onPick: (slug: string | null) => void
    onWatched: (item: WatchItem, date: string) => void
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
        <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', paddingRight: 2 }}>
                <Box
                    component={Link}
                    href={titleHref(item.slug)}
                    sx={{
                        ...pressRowSx,
                        flex: 1,
                        minWidth: 0,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.5,
                        padding: '10px 12px 10px 16px',
                        color: 'inherit',
                        textDecoration: 'none',
                    }}>
                    <Poster title={title} width={46} />
                    <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>{title.title}</Box>
                        <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>
                            {[where, title.providers[0]].filter(Boolean).join(' · ')}
                        </Box>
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
                {onUpdate && (
                    <Box
                        component="button"
                        type="button"
                        onClick={() =>
                            next
                                ? onUpdate(item, withProgress(item, next, localDateString()))
                                : onPick(picking ? null : item.slug)
                        }
                        aria-expanded={next ? undefined : picking}
                        aria-label={next ? `Watched season ${next.season}, episode ${next.episode} of ${title.title}` : `Mark ${title.title} watched`}
                        sx={{
                            ...plainButtonSx,
                            ...hardShadow,
                            ...pressShadowSx,
                            flexShrink: 0,
                            height: 40,
                            minWidth: 64,
                            paddingX: 1.25,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 0.5,
                            fontSize: 13,
                            fontWeight: 700,
                            borderRadius: '4px',
                            backgroundColor: colors.primaryYellow,
                        }}>
                        <IconCheck size={15} stroke={2.4} />
                        {next ? `E${next.episode}` : 'Finished'}
                    </Box>
                )}
            </Box>
            <WhenPanel item={item} open={picking} onPick={onPick} onWatched={onWatched} />
        </Box>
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
            <Box sx={flatListSx}>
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

/** Opens under a row whose check was tapped: the second tap that counts. */
function WhenPanel({ item, open, onPick, onWatched }: RowActions & { item: WatchItem; open: boolean }) {
    return (
        <AnimatedHeight>
            {open && (
                <Box sx={{ padding: '4px 16px 14px' }}>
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
        <Box
            sx={{
                'animation': fresh ? 'freshRow 1.8s ease-out' : 'none',
                '@keyframes freshRow': { '0%, 40%': { backgroundColor: colors.primaryYellow }, '100%': { backgroundColor: 'transparent' } },
            }}>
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
                        padding: '10px 4px 10px 16px',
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
                {canEdit && (
                    <Box
                        component="button"
                        type="button"
                        aria-label={`Mark ${title.title} watched`}
                        aria-expanded={picking}
                        onClick={() => onPick(picking ? null : item.slug)}
                        sx={{
                            ...plainButtonSx,
                            ...pressIconSx,
                            width: 44,
                            height: 44,
                            marginRight: 1.25,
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
                                backgroundColor: picking ? colors.primaryYellow : colors.secondaryYellow,
                                transition: 'background-color 0.15s',
                            }}>
                            <IconCheck size={17} />
                        </Box>
                    </Box>
                )}
            </Box>
            <WhenPanel item={item} open={picking} onPick={onPick} onWatched={onWatched} />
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
        (item: WatchItem, date: string) => {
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
                <EmptyNote>{watching.length ? 'Nothing else saved yet' : 'Nothing saved yet'}</EmptyNote>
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
                        <Box onPointerDown={onPointerDown} sx={flatListSx}>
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
