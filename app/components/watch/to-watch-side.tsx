'use client'

/** The Watchlist side: what you're in the middle of (Now showing), then the
 *  rest of the list as posters (Coming soon). */
import { Box } from '@mui/material'
import { IconCheck } from '@tabler/icons-react'
import Link from 'next/link'
import { memo, useEffect, useRef, useState } from 'react'

import { colors, pressRowSx, watchColors } from '@/lib/colors'
import { filterToWatch, genresOf, isToWatch, isWatching, resumeText, runtimeText, seasonsText, yearsText } from '@/lib/watch/list'
import { nextEpisode, seasonUnderway, tapEpisode, watchedInSeason, withProgress } from '@/lib/watch/progress'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useProgressiveCount } from 'hooks/use-progressive-count'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { LitFrame, LitWord, Marquee } from './marquee'
import { EmptyNote, plainButtonSx, Poster, pressRoundSx, RatingsLine, roundSx, Scores } from './watch-bits'
import { ImdbLogo, ProviderLogo } from './watch-logos'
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
                ...pressRoundSx,
                alignSelf: 'stretch',
                width: 58,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
            <Box sx={{ ...roundSx(lit), width: 38, height: 38 }}>
                <IconCheck size={19} stroke={2} />
            </Box>
        </Box>
    )
}

const ROW_POSTER = 64
const ROW_GAP = 12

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
                sx={{ ...pressRowSx, flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: `${ROW_GAP}px`, padding: `10px 9px 10px ${ROW_GAP}px`, color: 'inherit', textDecoration: 'none' }}>
                <Poster title={title} width={ROW_POSTER} look="soft" />
                <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <Box sx={{ fontSize: 17, fontWeight: 900, lineHeight: '20px', overflowWrap: 'anywhere' }}>{title.title}</Box>
                    {season && next && (
                        <>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: 13, lineHeight: '20px', color: colors.primaryBrown, whiteSpace: 'nowrap' }}>
                                <Box component="b" sx={{ flexShrink: 0, padding: '0 6px', borderRadius: '5px', backgroundColor: colors.primaryYellow, fontSize: 12, lineHeight: '20px', color: colors.primaryBlack }}>
                                    S{next.season} E{next.episode}
                                </Box>
                                <Box sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{name || 'Up next'}</Box>
                            </Box>
                            {/* A set width for the count, so every row's bar is the same */}
                            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 34px', gap: '8px', alignItems: 'center', lineHeight: '14px', color: colors.primaryBrown }}>
                                <Box sx={{ height: 5, borderRadius: '3px', overflow: 'hidden', backgroundColor: 'rgb(9 4 1 / 0.1)' }}>
                                    <Box
                                        style={{ width: `${(seen / season.episodes) * 100}%` }}
                                        sx={{ height: '100%', borderRadius: '3px', background: `linear-gradient(90deg, #e09a2e, ${colors.primaryYellow})`, transition: 'width 0.25s ease-out' }}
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
            <LitFrame glow={fresh} corner={provider && <ProviderLogo name={provider} size={22} onCover />}>
                <Poster title={title} width="fill" look="bare" />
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

/** What the score switch asks for. */
const GOOD_IMDB = 8
/** The fade at the end of the line, saying there's more. */
const FADE_PX = 26

/** Coming soon's filters, as lettering on its sign: one tap lights a word and
 *  shows what it says. Score and genres are a line you swipe. */
function SignFilters({ genres }: { genres: string[] }) {
    const { kind, minImdb, genre } = useWatchViewStore((s) => s.toWatch)
    const set = useWatchViewStore((s) => s.setToWatch)
    const rowRef = useRef<HTMLDivElement>(null)
    // Coming back to a genre that's further along the line
    useEffect(() => {
        const row = rowRef.current
        const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]:not(:first-of-type)')
        if (!row || !on) return
        const left = on.offsetLeft - row.offsetLeft
        if (left + on.offsetWidth > row.clientWidth - FADE_PX) row.scrollLeft = left - (row.clientWidth - on.offsetWidth) / 2
    }, [])
    return (
        <>
            <Box role="group" aria-label="Type" sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                <LitWord big on={!kind} onClick={() => set({ kind: null })}>All</LitWord>
                <LitWord big on={kind === 'movie'} onClick={() => set({ kind: 'movie' })}>Movies</LitWord>
                <LitWord big on={kind === 'tv'} onClick={() => set({ kind: 'tv' })}>TV</LitWord>
            </Box>
            <Box
                ref={rowRef}
                role="group"
                aria-label="Score and genre"
                sx={{
                    'display': 'flex',
                    // The last word can scroll clear of the fade
                    'padding': `0 ${FADE_PX}px 0 4px`,
                    'overflowX': 'auto',
                    'overscrollBehaviorX': 'contain',
                    'scrollbarWidth': 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                    'maskImage': `linear-gradient(90deg, #000 calc(100% - ${FADE_PX}px), transparent)`,
                }}>
                <LitWord on={minImdb > 0} onClick={() => set({ minImdb: minImdb ? 0 : GOOD_IMDB })}>
                    <ImdbLogo height={13} />
                    {minImdb || GOOD_IMDB}+
                </LitWord>
                {genres.map((g) => (
                    <LitWord key={g} on={genre === g} onClick={() => set({ genre: genre === g ? null : g })}>{g}</LitWord>
                ))}
            </Box>
        </>
    )
}

export function ToWatchSide({ items, onUpdate }: {
    items: WatchItem[]
    /** Missing = just looking at this list. */
    onUpdate?: OnUpdate
}) {
    const filters = useWatchViewStore((s) => s.toWatch)
    const fresh = useWatchViewStore((s) => s.fresh)
    const titleHref = useTitleHref()

    const watching = items.filter(isWatching)
    const saved = items.filter(isToWatch)
    const shown = filterToWatch(saved, filters)
    const visible = shown.slice(0, useProgressiveCount(shown.length))
    // Only genres that have something to show; a chosen one stays regardless
    const genres = genresOf(filterToWatch(saved, { kind: filters.kind, minImdb: 0, genre: null }))
    if (filters.genre && !genres.includes(filters.genre)) genres.push(filters.genre)

    const onPointerDown = usePressPrefetch(shown[0] && titleHref(shown[0].slug))

    if (!watching.length && !saved.length) return <EmptyNote>Nothing saved yet</EmptyNote>
    return (
        <>
            {watching.length > 0 && (
                <Marquee title="Now showing" kind="grand">
                    <Box
                        sx={{
                            'backgroundColor': colors.primaryWhite,
                            '& > * + *': { position: 'relative' },
                            // Starts after the covers
                            '& > * + *::before': { content: '""', position: 'absolute', top: 0, left: ROW_POSTER + ROW_GAP * 2, right: 0, height: '1px', backgroundColor: 'rgb(9 4 1 / 0.13)' },
                        }}>
                        {watching.map((item) => <ShowingRow key={item.slug} item={item} onUpdate={onUpdate} />)}
                    </Box>
                </Marquee>
            )}
            {saved.length > 0 && (
                <Marquee title="Coming soon" kind="low">
                    <SignFilters genres={genres} />
                    <Box sx={{ padding: '0 12px 14px', color: colors.primaryWhite }}>
                        {shown.length === 0 ? (
                            <Box sx={{ padding: '28px 0 16px', textAlign: 'center', fontSize: 14, color: watchColors.nightText }}>Nothing matches</Box>
                        ) : (
                            <Box
                                onPointerDown={onPointerDown}
                                sx={{ marginTop: 1, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '18px 12px' }}>
                                {visible.map((item) => <PosterCell key={item.slug} item={item} fresh={fresh === item.slug} />)}
                            </Box>
                        )}
                    </Box>
                </Marquee>
            )}
        </>
    )
}
