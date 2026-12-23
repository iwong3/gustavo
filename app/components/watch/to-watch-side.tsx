'use client'

/** The Watchlist side: what you're in the middle of (Now showing), then the
 *  rest of the list as posters (Coming soon). */
import { Box } from '@mui/material'
import { IconAdjustmentsHorizontal, IconCheck } from '@tabler/icons-react'
import Link from 'next/link'
import { memo, useEffect, useState } from 'react'

import { colors, pressIconSx, pressRowSx, watchColors } from '@/lib/colors'
import { filterToWatch, genresOf, isToWatch, isWatching, resumeText, runtimeText, seasonsText, yearsText } from '@/lib/watch/list'
import { nextEpisode, seasonUnderway, tapEpisode, watchedInSeason, withProgress } from '@/lib/watch/progress'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { LitFrame, Marquee } from './marquee'
import { Chip, EmptyNote, HAIRLINE, LIST_TINT, plainButtonSx, Poster, RatingsLine, Scores } from './watch-bits'
import { ProviderLogo } from './watch-logos'
import { useWatchViewStore } from './watch-view-store'

type OnUpdate = (item: WatchItem, state: WatchState) => void

const LIT_MS = 450

/** Seen the episode the row names: lights up when tapped, as the row moves on
 *  to the next one. */
function SeenButton({ label, onClick }: { label: string; onClick: () => void }) {
    const [lit, setLit] = useState(false)
    useEffect(() => {
        if (!lit) return
        const t = setTimeout(() => setLit(false), LIT_MS)
        return () => clearTimeout(t)
    }, [lit])
    return (
        <Box
            component="button"
            type="button"
            aria-label={label}
            onClick={() => {
                setLit(true)
                onClick()
            }}
            sx={{
                ...plainButtonSx,
                ...pressIconSx,
                alignSelf: 'stretch',
                width: 58,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
            <Box
                sx={{
                    width: 38,
                    height: 38,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: HAIRLINE,
                    borderRadius: '50%',
                    backgroundColor: lit ? colors.primaryYellow : colors.primaryWhite,
                    transition: 'background-color 0.15s',
                }}>
                <IconCheck size={19} stroke={2} />
            </Box>
        </Box>
    )
}

/** One you're watching: the episode you're on, and a one-tap "seen it". */
function ShowingRow({ item, onUpdate }: {
    item: WatchItem
    /** Missing = just looking at this list. */
    onUpdate?: OnUpdate
}) {
    const { title, progress } = item
    const href = useTitleHref()(item.slug)
    const next = nextEpisode(title.seasons, progress)
    const season = seasonUnderway(item)
    const seen = season ? watchedInSeason(season, progress) : 0
    const count = season ? `${seen}/${season.episodes}` : ''
    const name = next && season?.names?.[next.episode - 1]
    const provider = title.providers[0]
    return (
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <Box
                component={Link}
                href={href}
                prefetch={false}
                data-href={href}
                sx={{ ...pressRowSx, flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '11px', padding: '8px 9px', color: 'inherit', textDecoration: 'none' }}>
                <Poster title={title} width={46} />
                <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <Box sx={{ fontSize: 17, fontWeight: 900, lineHeight: '20px', textTransform: 'uppercase', letterSpacing: '0.3px', overflowWrap: 'anywhere' }}>{title.title}</Box>
                    {season && next && (
                        <>
                            <Box sx={{ fontSize: 13, lineHeight: '18px', color: colors.primaryBrown, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {!name && 'Up next: '}
                                <Box component="b" sx={{ color: colors.primaryBlack }}>S{next.season} E{next.episode}</Box>
                                {name && ` · ${name}`}
                            </Box>
                            {/* A set width for the count, so every row's bar is the same */}
                            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 34px', gap: '8px', alignItems: 'center', lineHeight: '14px', color: colors.primaryBrown }}>
                                <Box sx={{ height: 7, boxSizing: 'border-box', border: HAIRLINE, backgroundColor: colors.secondaryYellow }}>
                                    <Box
                                        style={{ width: `${(seen / season.episodes) * 100}%` }}
                                        sx={{ height: '100%', backgroundColor: LIST_TINT, transition: 'width 0.25s ease-out' }}
                                    />
                                </Box>
                                <Box sx={{ whiteSpace: 'nowrap', fontSize: count.length > 5 ? 9 : 11 }}>{count}</Box>
                            </Box>
                        </>
                    )}
                    <RatingsLine title={title}>{provider && <ProviderLogo name={provider} />}</RatingsLine>
                </Box>
            </Box>
            {onUpdate && next && (
                <SeenButton
                    label={`Watched season ${next.season}, episode ${next.episode} of ${title.title}`}
                    onClick={() => onUpdate(item, withProgress(item, tapEpisode(progress, next.season, next.episode), localDateString()))}
                />
            )}
        </Box>
    )
}

/** One to watch, as a poster on the wall. Its page is where it's marked. */
const PosterCell = memo(function PosterCell({ item, fresh }: {
    item: WatchItem
    /** Just added. */
    fresh: boolean
}) {
    const { title } = item
    const href = useTitleHref()(item.slug)
    const length = title.mediaType === 'tv' ? seasonsText(title) : runtimeText(title.runtimeMinutes)
    // One already started says where you'd pick it up
    const details = resumeText(item) ?? [yearsText(title), length].filter(Boolean).join(' · ')
    const provider = title.providers[0]
    return (
        <Box
            component={Link}
            href={href}
            prefetch={false}
            data-href={href}
            sx={{
                'minWidth': 0,
                'display': 'flex',
                'flexDirection': 'column',
                'gap': '4px',
                'color': 'inherit',
                'textDecoration': 'none',
                'transition': 'transform 0.1s',
                '&:active': { transform: 'scale(0.97)' },
            }}>
            <LitFrame glow={fresh}>
                <Poster title={title} width="fill" />
                {provider && (
                    <Box sx={{ position: 'absolute', right: 8, bottom: 8 }}>
                        <ProviderLogo name={provider} size={22} onCover />
                    </Box>
                )}
            </LitFrame>
            <Box
                sx={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    fontSize: 13,
                    fontWeight: 700,
                    lineHeight: '16px',
                    overflowWrap: 'anywhere',
                }}>
                {title.title}
            </Box>
            {details && <Box sx={{ fontSize: 12, lineHeight: '15px', color: watchColors.nightText }}>{details}</Box>}
            <Scores title={title} small color={colors.primaryWhite} />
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

    if (!watching.length && !saved.length) return <EmptyNote>Nothing saved yet</EmptyNote>
    return (
        <>
            {watching.length > 0 && (
                <Marquee title="Now showing" color={watchColors.sign}>
                    <Box
                        sx={{
                            'borderTop': HAIRLINE,
                            'borderBottom': HAIRLINE,
                            'backgroundColor': colors.primaryWhite,
                            '& > * + *': { borderTop: `2px solid ${watchColors.rail}` },
                        }}>
                        {watching.map((item) => <ShowingRow key={item.slug} item={item} onUpdate={onUpdate} />)}
                    </Box>
                </Marquee>
            )}
            {saved.length > 0 && (
                <Marquee title="Coming soon" color={watchColors.night}>
                    <Box sx={{ padding: '8px 10px 12px', color: colors.primaryWhite }}>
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
                        {shown.length === 0 ? (
                            <Box sx={{ padding: '28px 0 16px', textAlign: 'center', fontSize: 14, color: watchColors.nightText }}>Nothing matches these filters</Box>
                        ) : (
                            <Box
                                onPointerDown={onPointerDown}
                                sx={{ marginTop: 1.5, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '16px 10px' }}>
                                {visible.map((item) => <PosterCell key={item.slug} item={item} fresh={fresh === item.slug} />)}
                            </Box>
                        )}
                    </Box>
                </Marquee>
            )}
        </>
    )
}
