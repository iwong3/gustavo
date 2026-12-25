'use client'

/** A movie or show's page body, saved or not. Straight on the page: nothing
 *  at the top is in a card. */
import { Box } from '@mui/material'
import { IconCheck, IconPlayerPlay } from '@tabler/icons-react'
import { type ComponentProps, useEffect, useRef, useState } from 'react'

import { colors, hardShadow, pressShadowSx, pressTextSx, watchColors } from '@/lib/colors'
import { runtimeText, seasonsText, yearsText } from '@/lib/watch/list'
import {
    fillSkipped, isEpisodeSeen, nextEpisode, skippedBefore, tapEpisode, tapSeason, totalEpisodes, watchedCount, watchedInSeason,
    withProgress,
} from '@/lib/watch/progress'
import type { MediaTitle, Progress, Season, WatchItem, WatchState } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { useToday } from 'hooks/use-today'

import { onWallsSx } from './room'
import { TheaterScreen } from './theater'
import { TitleActions } from './title-actions'
import { BRASS_PLATE } from './sign-line'
import { CheckBox, HAIRLINE, LIST_TINT, plainButtonSx, Poster, RatingsLine, SectionHead } from './watch-bits'
import { ProviderLink } from './watch-logos'

/** How far the cover reaches up: over the seats, clear of the trailer. */
const OVERLAP = 52
const COVER = 100

/** The trailer's own picture; YouTube has the large one for most videos and
 *  the small one (with black bars, cropped off here) for all. */
function TrailerStill({ videoKey }: { videoKey: string }) {
    const [size, setSize] = useState<'maxresdefault' | 'hqdefault' | null>('maxresdefault')
    const smaller = () => setSize((s) => (s === 'maxresdefault' ? 'hqdefault' : null))
    return (
        <Box
            component="a"
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(videoKey)}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Play the trailer"
            sx={{
                'position': 'relative',
                'display': 'block',
                'aspectRatio': '2 / 1',
                'backgroundColor': LIST_TINT,
                'color': colors.primaryBlack,
                'overflow': 'hidden',
                '&:active > span': { boxShadow: 'none', transform: 'translate(2px, 2px)' },
            }}>
            {size && (
                <img
                    key={size}
                    src={`https://i.ytimg.com/vi/${encodeURIComponent(videoKey)}/${size}.jpg`}
                    alt=""
                    decoding="async"
                    onError={smaller}
                    // A missing one comes back as a tiny grey picture, not an error
                    onLoad={(e) => e.currentTarget.naturalWidth <= 120 && smaller()}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
            )}
            <Box
                component="span"
                sx={{
                    ...hardShadow,
                    position: 'absolute',
                    top: 'calc(50% - 28px)',
                    left: 'calc(50% - 28px)',
                    width: 56,
                    height: 56,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '50%',
                    backgroundColor: colors.primaryWhite,
                    transition: 'transform 0.1s, box-shadow 0.1s',
                }}>
                <IconPlayerPlay size={25} stroke={1.9} fill={colors.primaryYellow} />
            </Box>
            <Box
                component="b"
                sx={{ position: 'absolute', right: 12, bottom: 10, padding: '3px 8px', borderRadius: '3px', backgroundColor: colors.primaryBlack, color: colors.primaryWhite, fontSize: 12, lineHeight: 1.3 }}>
                Trailer
            </Box>
        </Box>
    )
}

function Hero({ title }: { title: MediaTitle }) {
    const years = title.mediaType === 'tv' && title.year && !title.endYear ? `${title.year}–now` : yearsText(title)
    const length = title.mediaType === 'movie' ? runtimeText(title.runtimeMinutes) : seasonsText(title)
    const facts = [years, length].filter(Boolean).join(' · ')
    const over = !!title.trailerKey
    const cover = over ? COVER : 124
    return (
        <>
            {title.trailerKey && (
                <TheaterScreen>
                    <TrailerStill key={title.trailerKey} videoKey={title.trailerKey} />
                </TheaterScreen>
            )}
            <Box component="section" sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}>
                <Box sx={{ position: 'relative', flexShrink: 0, ...(over && { marginTop: `-${OVERLAP}px`, marginLeft: '14px' }) }}>
                    <Poster title={title} width={cover} look="raised" />
                </Box>
                <Box
                    sx={{
                        minWidth: 0,
                        // Beside the part of the cover that's below the trailer
                        minHeight: cover * 1.5 - (over ? OVERLAP : 0),
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center',
                        gap: over ? 0.5 : 1,
                    }}>
                    <Box
                        component="h2"
                        sx={{
                            margin: 0,
                            // Long names step down instead of running past the cover
                            fontSize: title.title.length > 32 ? 20 : title.title.length > 18 ? 24 : 28,
                            fontWeight: 900,
                            lineHeight: 1.05,
                            overflowWrap: 'anywhere',
                        }}>
                        {title.title}
                    </Box>
                    {facts && <Box sx={{ fontSize: 14, lineHeight: 1.4 }}>{facts}</Box>}
                    {title.genres.length > 0 && (
                        <Box sx={{ fontSize: 13, color: watchColors.wallSoft }}>{title.genres.join(', ')}</Box>
                    )}
                </Box>
            </Box>
        </>
    )
}

const SHORT = 105

/** The first two lines or so; a tap shows the rest. */
function Overview({ text }: { text: string }) {
    const [all, setAll] = useState(false)
    const textSx = { fontSize: 14, lineHeight: 1.5 } as const
    if (text.length <= SHORT * 1.3) return <Box sx={textSx}>{text}</Box>
    const short = text.slice(0, text.lastIndexOf(' ', SHORT)).replace(/[\s,.;:–—-]+$/, '')
    return (
        <AnimatedHeight>
            <Box
                component="button"
                type="button"
                aria-expanded={all}
                onClick={() => setAll(!all)}
                sx={{ ...plainButtonSx, ...pressTextSx, ...textSx, display: 'block', width: '100%', textAlign: 'left' }}>
                {all ? text : `${short}… `}
                {!all && <Box component="b" sx={{ fontSize: 13, textDecoration: 'underline', textUnderlineOffset: '3px' }}>More</Box>}
            </Box>
        </AnimatedHeight>
    )
}

/** How much of the next season shows past the one you're in. */
const PEEK = 30

/** Every season as a button, scrolling sideways when they don't fit. */
function SeasonPicker({ seasons, progress, value, onPick }: {
    seasons: Season[]
    progress: Progress
    value: number
    onPick: (season: number) => void
}) {
    const rowRef = useRef<HTMLDivElement>(null)
    // The one you're in may be out of sight in a long show, or have its neighbor
    // cut off so exactly that nothing says there are more
    useEffect(() => {
        const row = rowRef.current
        const on = row?.querySelector<HTMLElement>('[aria-pressed="true"]')
        if (!row || !on) return
        const left = on.offsetLeft - row.offsetLeft
        if (left - PEEK < row.scrollLeft || left + on.offsetWidth + PEEK > row.scrollLeft + row.clientWidth) {
            row.scrollLeft = left - (row.clientWidth - on.offsetWidth) / 2
        }
    }, [value])
    return (
        <Box
            ref={rowRef}
            role="group"
            aria-label="Season"
            sx={{
                'display': 'flex',
                'gap': 0.75,
                'marginX': -2,
                // Room for the shadows, which scrolling would cut off
                'marginBottom': '-2px',
                'padding': '0 18px 2px 16px',
                'overflowX': 'auto',
                'overscrollBehaviorX': 'contain',
                'scrollbarWidth': 'none',
                '&::-webkit-scrollbar': { display: 'none' },
            }}>
            {seasons.map((s) => {
                const on = s.number === value
                const done = s.episodes > 0 && watchedInSeason(s, progress) === s.episodes
                return (
                    <Box
                        key={s.number}
                        component="button"
                        type="button"
                        aria-pressed={on}
                        aria-label={`Season ${s.number}${done ? ', watched' : ''}`}
                        onClick={() => onPick(s.number)}
                        sx={{
                            ...plainButtonSx,
                            ...hardShadow,
                            ...pressShadowSx,
                            'color': colors.primaryBlack,
                            'flex': '1 0 54px',
                            'height': 40,
                            'boxSizing': 'border-box',
                            'display': 'flex',
                            'alignItems': 'center',
                            'justifyContent': 'center',
                            'gap': 0.5,
                            'fontSize': 14,
                            'fontWeight': on ? 700 : 500,
                            'borderRadius': '4px',
                            'background': on ? BRASS_PLATE : colors.primaryWhite,
                        }}>
                        {done && <IconCheck size={14} stroke={2.6} />}S{s.number}
                    </Box>
                )
            })}
        </Box>
    )
}

/** A season's box: tap to mark all of it, or none. */
function SeasonBox({ season, seen, onClick }: { season: Season; seen: number; onClick?: () => void }) {
    const all = seen === season.episodes
    return (
        <Box
            component="button"
            type="button"
            role="checkbox"
            disabled={!onClick}
            aria-checked={all ? true : seen > 0 ? 'mixed' : false}
            aria-label={`All of season ${season.number} watched`}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                'width': 44, 'height': 44, 'marginLeft': '-9px', 'display': 'flex', 'alignItems': 'center', 'justifyContent': 'center',
                ...(onClick && {
                    '& > div': { ...hardShadow, transition: pressShadowSx.transition },
                    '&:active > div': pressShadowSx['&:active'],
                }),
                '&:disabled': { cursor: 'default', color: 'inherit' },
            }}>
            <CheckBox state={all ? 'on' : seen > 0 ? 'some' : 'off'} />
        </Box>
    )
}

function Episodes({ item, onChange }: { item: WatchItem; onChange?: (state: WatchState) => void }) {
    const today = useToday()
    const { title: { seasons }, progress } = item
    const next = nextEpisode(seasons, progress)
    // Follows what's up next until you pick or mark something
    const [picked, setPicked] = useState<number | null>(null)
    const season = seasons.find((s) => s.number === (picked ?? next?.season ?? progress?.season)) ?? seasons[0]
    const seen = watchedInSeason(season, progress)
    const gap = skippedBefore(progress)
    const total = totalEpisodes(seasons)
    const set = onChange && ((p: Progress, finishedOn: string | null = today) => onChange(withProgress(item, p, finishedOn)))

    return (
        <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            <SectionHead title="Episodes" right={progress ? `${watchedCount(seasons, progress)} of ${total} watched` : `${total}`} />
            {/* Not started, Watched up top is the one to tap */}
            {progress && next && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                    <Box>
                        <Box sx={{ fontSize: 13 }}>Up next</Box>
                        <Box sx={{ fontSize: 17, fontWeight: 700, lineHeight: 1.25 }}>Season {next.season}, episode {next.episode}</Box>
                    </Box>
                    {set && (
                        <Box
                            component="button"
                            type="button"
                            aria-label={`Watched season ${next.season}, episode ${next.episode}`}
                            onClick={() => {
                                setPicked(null)
                                set(tapEpisode(progress, next.season, next.episode))
                            }}
                            sx={{
                                ...plainButtonSx,
                                ...hardShadow,
                                ...pressShadowSx,
                                color: colors.primaryBlack,
                                flexShrink: 0,
                                height: 40,
                                boxSizing: 'border-box',
                                marginRight: '2px',
                                paddingX: 1.75,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.75,
                                fontSize: 13,
                                fontWeight: 700,
                                borderRadius: '20px',
                                background: BRASS_PLATE,
                            }}>
                            <IconCheck size={17} stroke={2.4} />
                            Watched
                        </Box>
                    )}
                </Box>
            )}
            {seasons.length > 1 && <SeasonPicker seasons={seasons} progress={progress} value={season.number} onPick={setPicked} />}
            <Box sx={{ display: 'flex', alignItems: 'center', marginY: -0.5 }}>
                <SeasonBox
                    season={season}
                    seen={seen}
                    onClick={
                        set &&
                        (() => {
                            setPicked(season.number)
                            // A whole season at once is catching the list up, not finishing it today
                            set(tapSeason(progress, season), null)
                        })
                    }
                />
                <Box sx={{ flex: 1, paddingLeft: 0.25, fontSize: 14 }}>
                    <b>Season {season.number}</b>
                    {season.year && <Box component="span" sx={{ marginLeft: 1, fontSize: 12, color: watchColors.wallSoft }}>{season.year}</Box>}
                </Box>
                <Box sx={{ fontSize: 13, fontWeight: 500 }}>{seen} of {season.episodes}</Box>
            </Box>
            <AnimatedHeight>
                {/* Room for the shadows at the edges */}
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 0.75, padding: '0 2px 2px 0' }}>
                    {Array.from({ length: season.episodes }, (_, i) => i + 1).map((n) => {
                        const done = isEpisodeSeen(progress, season.number, n)
                        const current = next?.season === season.number && next.episode === n
                        return (
                            <Box
                                key={n}
                                component="button"
                                type="button"
                                aria-label={`Episode ${n}${current ? ', up next' : ''}`}
                                aria-pressed={done}
                                disabled={!set}
                                onClick={() => {
                                    setPicked(season.number)
                                    set?.(tapEpisode(progress, season.number, n))
                                }}
                                sx={{
                                    ...plainButtonSx,
                                    'color': colors.primaryBlack,
                                    'height': 44,
                                    'fontSize': 15,
                                    'fontWeight': done || current ? 700 : 400,
                                    'border': HAIRLINE,
                                    'borderRadius': '4px',
                                    'background': done ? BRASS_PLATE : colors.primaryWhite,
                                    // Just looking, there's nothing to press
                                    ...(set && { ...hardShadow, ...pressShadowSx }),
                                    '&:disabled': { cursor: 'default' },
                                }}>
                                {n}
                            </Box>
                        )
                    })}
                    {set && gap?.season === season.number && (
                        <Box
                            component="button"
                            type="button"
                            onClick={() => set(fillSkipped(progress))}
                            sx={{
                                ...plainButtonSx, ...pressTextSx,
                                gridColumn: '1 / -1', justifySelf: 'start', height: 40, fontSize: 13, fontWeight: 700,
                                textDecoration: 'underline', textUnderlineOffset: '3px',
                            }}>
                            {gap.from === gap.to ? `Mark ${gap.to} watched too` : `Mark ${gap.from}–${gap.to} watched too`}
                        </Box>
                    )}
                </Box>
            </AnimatedHeight>
        </Box>
    )
}

function Facts({ title }: { title: MediaTitle }) {
    const facts = [
        [title.mediaType === 'movie' ? 'Director' : 'Created by', title.creators],
        ['Cast', title.cast],
    ] as const
    if (!title.creators.length && !title.cast.length) return null
    return (
        <Box
            component="dl"
            sx={{
                'margin': 0,
                'display': 'grid',
                'gridTemplateColumns': '76px minmax(0, 1fr)',
                'gap': '6px 12px',
                'fontSize': 13,
                '& dt': { color: watchColors.wallSoft },
                '& dd': { margin: 0 },
            }}>
            {facts.map(([label, names]) =>
                names.length ? (
                    <Box key={label} sx={{ display: 'contents' }}>
                        <dt>{label}</dt>
                        <dd>{names.join(', ')}</dd>
                    </Box>
                ) : null
            )}
        </Box>
    )
}

/** `item`: not on this list → a blank To watch item around the title. */
export function TitleDetail({ isMember, ...props }: ComponentProps<typeof TitleActions> & { isMember: boolean }) {
    const { item, canEdit, onChange, onRate } = props
    const { title, rating } = item
    const providers = title.providers.slice(0, 3)
    return (
        <Box sx={{ ...onWallsSx, display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: 450, padding: 2, boxSizing: 'border-box' }}>
            <Hero title={title} />
            <TitleActions {...props} onRate={isMember || rating ? onRate : undefined} />
            <RatingsLine title={title}>
                {providers.length > 0 && providers.map((name) => <ProviderLink key={name} name={name} title={title} size={30} />)}
            </RatingsLine>
            {title.overview && <Overview text={title.overview} />}
            {title.seasons.length > 0 && <Episodes item={item} onChange={canEdit ? onChange : undefined} />}
            <Facts title={title} />
        </Box>
    )
}
