'use client'

/** A movie or show's page body, saved or not. */
import { Box } from '@mui/material'
import { IconCheck, IconChevronRight, IconPlayerPlay } from '@tabler/icons-react'
import { useState } from 'react'

import { cardSx, colors, hardShadow, pressRowSx, pressShadowSx, watchColors } from '@/lib/colors'
import { runtimeText, lengthText } from '@/lib/watch/list'
import { nextEpisode, tapEpisode, totalEpisodes, watchedCount, watchedInSeason, withProgress, withStatus } from '@/lib/watch/progress'
import type { MediaTitle, Season, WatchItem, WatchState, WatchStatus } from '@/lib/watch/types'
import { useToday } from 'hooks/use-today'

import { HAIRLINE, listCardSx, plainButtonSx, Poster, RatingButtons, Scores, SectionHead } from './watch-bits'

const STATUSES: { value: WatchStatus; label: string }[] = [
    { value: 'to_watch', label: 'To watch' },
    { value: 'watching', label: 'Watching' },
    { value: 'watched', label: 'Watched' },
]

function yearsText(t: MediaTitle): string | null {
    if (t.mediaType === 'movie' || !t.year) return t.year ? String(t.year) : null
    if (t.endYear === null) return `${t.year}–`
    return t.endYear === t.year ? `${t.year}, ended` : `${t.year}–${t.endYear}, ended`
}

function Hero({ title }: { title: MediaTitle }) {
    const length = title.mediaType === 'movie' ? runtimeText(title.runtimeMinutes) : lengthText(title)
    return (
        <Box component="section" sx={{ display: 'flex', gap: 2 }}>
            <Poster title={title} width={124} shadow />
            <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1 }}>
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
                <Box sx={{ fontSize: 14, lineHeight: 1.4 }}>
                    {[yearsText(title), length].filter(Boolean).map((line) => (
                        <Box key={line}>{line}</Box>
                    ))}
                </Box>
                {title.genres.length > 0 && (
                    <Box sx={{ fontSize: 13, color: colors.primaryBrown }}>{title.genres.join(', ')}</Box>
                )}
                <Scores title={title} />
            </Box>
        </Box>
    )
}

function StatusControl({ value, onChange }: { value: WatchStatus | null; onChange: (s: WatchStatus) => void }) {
    return (
        <Box role="group" aria-label="Status" sx={{ ...cardSx, display: 'flex', height: 44, boxSizing: 'border-box', overflow: 'hidden' }}>
            {STATUSES.map((s, i) => (
                <Box
                    key={s.value}
                    component="button"
                    type="button"
                    aria-pressed={value === s.value}
                    onClick={() => onChange(s.value)}
                    sx={{
                        ...plainButtonSx,
                        flex: 1,
                        borderLeft: i ? HAIRLINE : 'none',
                        fontSize: 14,
                        fontWeight: value === s.value ? 700 : 400,
                        backgroundColor: value === s.value ? colors.primaryYellow : 'transparent',
                        transition: 'background-color 0.15s',
                    }}>
                    {s.label}
                </Box>
            ))}
        </Box>
    )
}

function SeasonRow({ season, seen, upNext, open, onToggle, onEpisode }: {
    season: Season
    seen: number
    /** The next episode's number, when it's in this season. */
    upNext: number | null
    open: boolean
    onToggle: () => void
    onEpisode: (episode: number) => void
}) {
    return (
        <Box>
            <Box
                component="button"
                type="button"
                aria-expanded={open}
                onClick={onToggle}
                sx={{
                    ...plainButtonSx,
                    ...pressRowSx,
                    width: '100%',
                    minHeight: 56,
                    padding: '8px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'left',
                }}>
                <Box component="span" sx={{ fontSize: 14 }}>
                    <b>Season {season.number}</b>
                    {season.year && (
                        <Box component="span" sx={{ display: 'block', fontSize: 12, color: colors.primaryBrown }}>
                            {season.year}
                        </Box>
                    )}
                </Box>
                <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 13, fontWeight: 500 }}>
                    {seen} of {season.episodes}
                    <IconChevronRight
                        size={18}
                        style={{ transform: open ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}
                    />
                </Box>
            </Box>
            {open && (
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                        gap: 0.75,
                        padding: 1.5,
                        borderTop: HAIRLINE,
                        backgroundColor: watchColors.tint,
                    }}>
                    {Array.from({ length: season.episodes }, (_, i) => i + 1).map((n) => {
                        const done = n <= seen
                        const current = n === upNext
                        return (
                            <Box
                                key={n}
                                component="button"
                                type="button"
                                aria-label={`Episode ${n}${done ? ', watched' : current ? ', up next' : ''}`}
                                onClick={() => onEpisode(n)}
                                sx={{
                                    ...plainButtonSx,
                                    height: 44,
                                    fontSize: 15,
                                    fontWeight: done || current ? 700 : 400,
                                    border: HAIRLINE,
                                    borderRadius: '4px',
                                    backgroundColor: done ? colors.primaryYellow : colors.primaryWhite,
                                    boxShadow: current ? `2px 2px 0px ${colors.primaryBlack}` : 'none',
                                    transition: 'transform 0.1s',
                                    '&:active': { transform: 'scale(0.94)' },
                                }}>
                                {n}
                            </Box>
                        )
                    })}
                </Box>
            )}
        </Box>
    )
}

function Episodes({ item, onChange }: { item: WatchItem; onChange: (state: WatchState) => void }) {
    const today = useToday()
    const { seasons } = item.title
    const next = nextEpisode(seasons, item.progress)
    // Follows the season you're in until you open or close one yourself
    const [picked, setPicked] = useState<number | null>(null)
    const open = picked ?? next?.season ?? null
    const total = totalEpisodes(seasons)

    return (
        <>
            <Box
                component="section"
                sx={{
                    ...cardSx,
                    backgroundColor: watchColors.tint,
                    minHeight: 70,
                    boxSizing: 'border-box',
                    padding: '12px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                }}>
                <Box>
                    <Box sx={{ fontSize: 13 }}>{next ? 'Up next' : item.title.endYear ? 'Finished' : 'Up to date'}</Box>
                    <Box sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25 }}>
                        {next ? `Season ${next.season}, episode ${next.episode}` : 'All caught up'}
                    </Box>
                </Box>
                {next && (
                    <Box
                        component="button"
                        type="button"
                        onClick={() => {
                            setPicked(null)
                            onChange(withProgress(item, next, today))
                        }}
                        sx={{
                            ...plainButtonSx,
                            flexShrink: 0,
                            height: 44,
                            paddingX: 1.75,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75,
                            fontSize: 14,
                            fontWeight: 700,
                            ...hardShadow,
                            borderRadius: '4px',
                            backgroundColor: colors.primaryYellow,
                            ...pressShadowSx,
                        }}>
                        <IconCheck size={17} stroke={2.4} />
                        Watched
                    </Box>
                )}
            </Box>
            <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <SectionHead title="Episodes" right={`${watchedCount(seasons, item.progress)} of ${total} watched`} />
                <Box sx={listCardSx}>
                    {seasons.map((s) => (
                        <SeasonRow
                            key={s.number}
                            season={s}
                            seen={watchedInSeason(s, item.progress)}
                            upNext={next?.season === s.number ? next.episode : null}
                            open={open === s.number}
                            onToggle={() => setPicked(open === s.number ? 0 : s.number)}
                            onEpisode={(n) => {
                                setPicked(s.number)
                                onChange(withProgress(item, tapEpisode(seasons, item.progress, s.number, n), today))
                            }}
                        />
                    ))}
                </Box>
            </Box>
        </>
    )
}

const dateText = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** "Watched Dec 19, 2026" — tap to change it, for things seen a while ago. */
function WatchedDate({ value, onChange }: { value: string; onChange: (date: string) => void }) {
    const today = useToday()
    return (
        <Box
            component="label"
            sx={{ position: 'relative', fontSize: 13, color: colors.primaryBrown, textDecoration: 'underline', textUnderlineOffset: '3px' }}>
            Watched {dateText(value)}
            {/* The native picker, invisible over the text (with a taller tap area) */}
            <Box
                component="input"
                type="date"
                aria-label="Date watched"
                value={value}
                max={today}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => e.target.value && onChange(e.target.value)}
                onClick={(e: React.MouseEvent<HTMLInputElement>) => {
                    // Desktop browsers open it only from the little icon
                    try {
                        e.currentTarget.showPicker()
                    } catch {}
                }}
                sx={{ position: 'absolute', inset: '-10px 0', width: '100%', opacity: 0, cursor: 'pointer' }}
            />
        </Box>
    )
}

function Rating({ item, onChange }: { item: WatchItem; onChange: (state: WatchState) => void }) {
    const { status, rating, watchedOn, progress } = item
    return (
        <Box component="section" sx={{ ...cardSx, padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <Box component="h2" sx={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
                    Your rating
                </Box>
                {watchedOn && (
                    <WatchedDate value={watchedOn} onChange={(d) => onChange({ status, rating, progress, watchedOn: d })} />
                )}
            </Box>
            <RatingButtons value={rating} onChange={(r) => onChange({ status, progress, watchedOn, rating: r })} />
        </Box>
    )
}

function Links({ title }: { title: MediaTitle }) {
    if (!title.providers.length && !title.trailerKey) return null
    return (
        <Box sx={{ display: 'flex', gap: 1.25 }}>
            {title.providers.length > 0 && (
                <Box sx={{ ...cardSx, flex: 1, minWidth: 0, minHeight: 44, boxSizing: 'border-box', padding: '6px 12px' }}>
                    <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>Streaming on</Box>
                    <Box sx={{ fontSize: 14, fontWeight: 700 }}>{title.providers.slice(0, 3).join(', ')}</Box>
                </Box>
            )}
            {title.trailerKey && (
                <Box
                    component="a"
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(title.trailerKey)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{
                        ...cardSx,
                        ...pressShadowSx,
                        minHeight: 44,
                        boxSizing: 'border-box',
                        paddingX: 2,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1,
                        fontSize: 14,
                        fontWeight: 700,
                        color: 'inherit',
                        textDecoration: 'none',
                    }}>
                    <IconPlayerPlay size={18} fill={colors.primaryYellow} />
                    Trailer
                </Box>
            )}
        </Box>
    )
}

function Facts({ title }: { title: MediaTitle }) {
    const facts = [
        [title.mediaType === 'movie' ? 'Director' : 'Created by', title.creators],
        ['Cast', title.cast],
    ] as const
    return (
        <Box
            component="dl"
            sx={{
                'margin': 0,
                'display': 'grid',
                'gridTemplateColumns': '76px minmax(0, 1fr)',
                'gap': '6px 12px',
                'fontSize': 13,
                '& dt': { color: colors.primaryBrown },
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

export function TitleDetail({ item, saved, onChange }: {
    /** Not saved yet → a blank To watch item around the title. */
    item: WatchItem
    saved: boolean
    /** Saves the title too, when it isn't yet. */
    onChange: (state: WatchState) => void
}) {
    const today = useToday()
    const { title, status } = item
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: 450, padding: 2, boxSizing: 'border-box' }}>
            <Hero title={title} />
            <StatusControl value={saved ? status : null} onChange={(s) => onChange(withStatus(item, s, today))} />
            {saved && status === 'watched' && <Rating item={item} onChange={onChange} />}
            {title.seasons.length > 0 && <Episodes item={item} onChange={onChange} />}
            <Links title={title} />
            {title.overview && <Box sx={{ fontSize: 14, lineHeight: 1.5 }}>{title.overview}</Box>}
            <Facts title={title} />
        </Box>
    )
}
