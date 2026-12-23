'use client'

/** A movie or show's page body, saved or not. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconChevronRight, IconMinus, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import { type ReactNode, useState } from 'react'

import { colors, hardShadow, pressIconSx, pressRowSx, pressShadowSx, pressTextSx } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import { lengthText, partSeenText, runtimeText, yearsText } from '@/lib/watch/list'
import {
    fillSkipped, isAllSeen, isCaughtUp, isEpisodeSeen, nextEpisode, skippedBefore, tapEpisode, tapSeason, totalEpisodes,
    seasonUnderway, watchedCount, watchedInSeason, withProgress, withStatus, withStopped,
} from '@/lib/watch/progress'
import type {
    MediaTitle, Progress, Season, WatchEntry, WatchItem, WatchList, WatchPerson, WatchRating, WatchState,
} from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { FormDateField } from 'components/form-date-field'
import { useToday } from 'hooks/use-today'

import { RATING_SIZE, RatingPicker } from './rating-picker'
import { SavedTag, stateTag } from './search-results'
import { bandSx, flatListSx, HAIRLINE, LIST_TINT, PeopleRatings, PersonIcon, plainButtonSx, Poster, RatingIcon, Scores, SectionHead } from './watch-bits'
import { ProviderLogo } from './watch-logos'
import { actionButtonSx, WhenWatched } from './when-watched'

const linkButtonSx = {
    ...plainButtonSx,
    ...pressTextSx,
    height: 44,
    fontSize: 13,
    fontWeight: 700,
    textDecoration: 'underline',
    textUnderlineOffset: '3px',
} as const

/** "Sat, Dec 19", with the year when it isn't this one. */
const dateText = (date: string, today: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
        ...(date.slice(0, 4) === today.slice(0, 4) ? { weekday: 'short' } : { year: 'numeric' }),
        month: 'short',
        day: 'numeric',
    })

/** Whose rating it is, for the icon beside it. */
export type Person = Omit<WatchPerson, 'id'>

/** Yours, which opens into the choices, then everyone else's on this list. */
function Ratings({ me, value, people, ratings, onRate }: {
    me: Person | null
    value: WatchRating | null
    people: WatchPerson[]
    ratings: WatchItem['ratings']
    /** Missing = you're not on this list and haven't rated it. */
    onRate?: (rating: WatchRating | null) => void
}) {
    const others = ratings.length > 0 && <PeopleRatings people={people} ratings={ratings} size={RATING_SIZE} />
    if (!onRate && !others) return null
    return (
        // The padding keeps the thumbs' taller tap area inside AnimatedHeight's clip
        <Box sx={{ margin: '-4px -8px -6px 0' }}>
            <AnimatedHeight>
                <Box
                    sx={{
                        display: 'flex',
                        // Not rated yet, yours is wide open: others go below.
                        // Rated, they sit beside it and slide off as it opens
                        flexWrap: value ? 'nowrap' : 'wrap',
                        gap: '6px 14px',
                        padding: '6px 0',
                    }}>
                    {onRate && (
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, height: RATING_SIZE, flexShrink: 0 }}>
                            <Box sx={{ width: RATING_SIZE, height: RATING_SIZE, flexShrink: 0 }}>
                                {me && <PersonIcon person={me} size={RATING_SIZE} />}
                            </Box>
                            <RatingPicker value={value} onChange={onRate} />
                        </Box>
                    )}
                    {others}
                </Box>
            </AnimatedHeight>
        </Box>
    )
}

function Hero({ title, children }: { title: MediaTitle; children?: ReactNode }) {
    const length = title.mediaType === 'movie' ? runtimeText(title.runtimeMinutes) : lengthText(title)
    const years = [yearsText(title), title.endYear && 'ended'].filter(Boolean).join(', ')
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
                    {[years, length].filter(Boolean).map((line) => (
                        <Box key={line}>{line}</Box>
                    ))}
                </Box>
                {title.genres.length > 0 && (
                    <Box sx={{ fontSize: 13, color: colors.primaryBrown }}>{title.genres.join(', ')}</Box>
                )}
                <Scores title={title} />
                {children}
            </Box>
        </Box>
    )
}

/** Not going on with a show for now: does it wait for you, or are you done? */
function StopWatching({ onLater, onDone, onCancel }: { onLater: () => void; onDone: () => void; onCancel: () => void }) {
    return (
        <Box sx={{ padding: '0 16px 3px' }}>
            <Box role="group" aria-label="Stop watching" sx={{ display: 'flex', gap: 1.25 }}>
                <Box component="button" type="button" onClick={onLater} sx={{ ...actionButtonSx, backgroundColor: colors.primaryYellow }}>
                    <IconBookmark size={17} stroke={2} />
                    Maybe later
                </Box>
                <Box component="button" type="button" onClick={onDone} sx={{ ...actionButtonSx, backgroundColor: colors.primaryWhite }}>
                    <RatingIcon rating="down" size={17} />
                    Not for me
                </Box>
            </Box>
            <Box component="button" type="button" onClick={onCancel} sx={linkButtonSx}>Cancel</Box>
        </Box>
    )
}

/** What you've done with it: a button until it's watched, then one line. */
function Status({ item, saved, canEdit, onChange, onRate }: {
    item: WatchItem
    saved: boolean
    canEdit: boolean
    onChange: (s: WatchState) => void
    onRate: (rating: WatchRating) => void
}) {
    const today = useToday()
    const [open, setOpen] = useState(false)
    const [stopping, setStopping] = useState(false)
    const isMovie = item.title.mediaType === 'movie'
    const set = (state: WatchState) => {
        setOpen(false)
        setStopping(false)
        onChange(state)
    }
    const notForMe = () => {
        set(withStopped(item, today))
        onRate('down')
    }

    let body
    if (saved && item.status === 'watched') {
        // Seasons left to see: the way back to Coming soon is in plain sight
        const more = !isAllSeen(item)
        const back = (
            <Box component="button" type="button" onClick={() => set(withStatus(item, 'to_watch', today))} sx={linkButtonSx}>
                Move to Coming soon
            </Box>
        )
        const stopped = more && seasonUnderway(item) ? partSeenText(item) : null
        body = (
            <>
                <Box sx={{ ...bandSx, marginX: 0, height: 48, boxSizing: 'border-box', paddingX: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                    <IconChecks size={18} />
                    <Box sx={{ flex: 1, fontSize: 15, fontWeight: 700 }}>
                        {stopped ?? (item.watchedOn ? `Watched ${dateText(item.watchedOn, today)}` : 'Watched')}
                    </Box>
                    {canEdit && (
                        <Box component="button" type="button" aria-expanded={open} onClick={() => setOpen(!open)} sx={linkButtonSx}>
                            {open ? 'Done' : 'Edit'}
                        </Box>
                    )}
                </Box>
                {open && (
                    <Box sx={{ padding: '12px 16px 3px', display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                        <FormDateField
                            label="Watched"
                            value={item.watchedOn ?? ''}
                            max={today}
                            onChange={(d) => d && onChange({ status: 'watched', progress: item.progress, watchedOn: d })}
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            {!more && back}
                            {item.watchedOn && (
                                <Box
                                    component="button"
                                    type="button"
                                    onClick={() => onChange({ status: 'watched', progress: item.progress, watchedOn: null })}
                                    sx={linkButtonSx}>
                                    Remove date
                                </Box>
                            )}
                        </Box>
                    </Box>
                )}
                {more && canEdit && <Box sx={{ paddingX: 2 }}>{back}</Box>}
            </>
        )
    } else if (!canEdit) {
        return null
    } else if (open) {
        body = (
            <Box sx={{ padding: '0 16px 3px' }}>
                <WhenWatched onCancel={() => setOpen(false)} onConfirm={(date) => set(withStatus(item, 'watched', date))} />
            </Box>
        )
    } else if (stopping) {
        body = <StopWatching onLater={() => set(withStatus(item, 'to_watch', today))} onDone={notForMe} onCancel={() => setStopping(false)} />
    } else if (!saved || isMovie) {
        body = (
            <Box sx={{ display: 'flex', gap: 1.25, padding: '0 16px 3px' }}>
                {!saved && (
                    <Box
                        component="button"
                        type="button"
                        onClick={() => onChange(withStatus(item, 'to_watch', today))}
                        sx={{ ...actionButtonSx, backgroundColor: colors.primaryYellow }}>
                        <IconPlus size={17} stroke={2.4} />
                        Add to list
                    </Box>
                )}
                <Box
                    component="button"
                    type="button"
                    onClick={() => setOpen(true)}
                    sx={{ ...actionButtonSx, backgroundColor: saved ? colors.primaryYellow : colors.primaryWhite }}>
                    <IconCheck size={17} stroke={2.4} />
                    Mark watched
                </Box>
            </Box>
        )
    } else {
        // A show follows its episodes; this is for one you saw long ago
        body = (
            <Box sx={{ paddingX: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 2 }}>
                {item.progress && (
                    <Box component="button" type="button" onClick={item.status === 'watching' ? () => setStopping(true) : notForMe} sx={linkButtonSx}>
                        {item.status === 'watching' ? 'Stop watching' : 'Not for me'}
                    </Box>
                )}
                <Box component="button" type="button" onClick={() => setOpen(true)} sx={linkButtonSx}>
                    {isCaughtUp(item) ? 'Mark finished' : 'Mark the whole show watched'}
                </Box>
            </Box>
        )
    }
    return (
        // Edge to edge, so AnimatedHeight doesn't clip the line or a shadow
        <Box component="section" sx={{ marginX: -2 }}>
            <AnimatedHeight>{body}</AnimatedHeight>
        </Box>
    )
}

/** A season's box: tap to mark all of it, or none. */
function SeasonBox({ season, seen, onClick }: { season: Season; seen: number; onClick: () => void }) {
    const all = seen === season.episodes
    return (
        <Box
            component="button"
            type="button"
            role="checkbox"
            aria-checked={all ? true : seen > 0 ? 'mixed' : false}
            aria-label={`All of season ${season.number} watched`}
            onClick={onClick}
            sx={{ ...plainButtonSx, ...pressIconSx, flexShrink: 0, width: 56, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Box
                sx={{
                    width: 26,
                    height: 26,
                    boxSizing: 'border-box',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: HAIRLINE,
                    borderRadius: '4px',
                    backgroundColor: seen > 0 ? colors.primaryYellow : colors.primaryWhite,
                }}>
                {all ? <IconCheck size={17} stroke={2.6} /> : seen > 0 && <IconMinus size={15} stroke={2.6} />}
            </Box>
        </Box>
    )
}

function SeasonRow({ season, progress, upNext, open, onToggle, onSeason, onEpisode, onFill }: {
    season: Season
    progress: Progress
    /** The next episode's number, when it's in this season. */
    upNext: number | null
    open: boolean
    onToggle: () => void
    /** These three missing = just looking. */
    onSeason?: () => void
    onEpisode?: (episode: number) => void
    onFill?: () => void
}) {
    const seen = watchedInSeason(season, progress)
    const gap = skippedBefore(progress)
    return (
        <Box>
            <Box sx={{ display: 'flex' }}>
                {onSeason && <SeasonBox season={season} seen={seen} onClick={onSeason} />}
                <Box
                    component="button"
                    type="button"
                    aria-expanded={open}
                    onClick={onToggle}
                    sx={{
                        ...plainButtonSx,
                        ...pressRowSx,
                        flex: 1,
                        minWidth: 0,
                        minHeight: 52,
                        padding: onSeason ? '8px 16px 8px 0' : '8px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        textAlign: 'left',
                    }}>
                    <Box component="span" sx={{ fontSize: 14 }}>
                        <b>Season {season.number}</b>
                        {season.year && (
                            <Box component="span" sx={{ marginLeft: 1, fontSize: 12, color: colors.primaryBrown }}>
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
            </Box>
            <AnimatedHeight>
                {open && (
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                            gap: 0.75,
                            padding: '2px 16px 16px',
                        }}>
                        {Array.from({ length: season.episodes }, (_, i) => i + 1).map((n) => {
                            const done = isEpisodeSeen(progress, season.number, n)
                            const current = n === upNext
                            return (
                                <Box
                                    key={n}
                                    component="button"
                                    type="button"
                                    aria-label={`Episode ${n}${current ? ', up next' : ''}`}
                                    aria-pressed={done}
                                    disabled={!onEpisode}
                                    onClick={() => onEpisode?.(n)}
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
                                        '&:disabled': { cursor: 'default', transform: 'none' },
                                    }}>
                                    {n}
                                </Box>
                            )
                        })}
                        {onFill && gap?.season === season.number && (
                            <Box component="button" type="button" onClick={onFill} sx={{ ...linkButtonSx, gridColumn: '1 / -1', justifySelf: 'start', marginBottom: -1.5 }}>
                                {gap.from === gap.to ? `Mark ${gap.to} watched too` : `Mark ${gap.from}–${gap.to} watched too`}
                            </Box>
                        )}
                    </Box>
                )}
            </AnimatedHeight>
        </Box>
    )
}

function Episodes({ item, onChange }: { item: WatchItem; onChange?: (state: WatchState) => void }) {
    const today = useToday()
    const { seasons } = item.title
    const next = nextEpisode(seasons, item.progress)
    // The season you're in is open; the rest are however you left them
    const [toggled, setToggled] = useState<Record<number, boolean>>({})
    const isOpen = (n: number) => toggled[n] ?? n === next?.season
    const setOpen = (n: number, open: boolean) => setToggled((t) => ({ ...t, [n]: open }))
    const total = totalEpisodes(seasons)
    const set = onChange && ((progress: Progress) => onChange(withProgress(item, progress, today)))

    return (
        <>
            <Box
                component="section"
                sx={{
                    ...bandSx,
                    backgroundColor: LIST_TINT,
                    minHeight: 68,
                    boxSizing: 'border-box',
                    padding: '10px 16px',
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
                {next && set && (
                    <Box
                        component="button"
                        type="button"
                        onClick={() => set(tapEpisode(item.progress, next.season, next.episode))}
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
                <Box sx={flatListSx}>
                    {seasons.map((s) => (
                        <SeasonRow
                            key={s.number}
                            season={s}
                            progress={item.progress}
                            upNext={next?.season === s.number ? next.episode : null}
                            open={isOpen(s.number)}
                            onToggle={() => setOpen(s.number, !isOpen(s.number))}
                            onSeason={set && (() => set(tapSeason(item.progress, s)))}
                            onEpisode={
                                set &&
                                ((n) => {
                                    setOpen(s.number, true)
                                    set(tapEpisode(item.progress, s.number, n))
                                })
                            }
                            onFill={set && (() => set(fillSkipped(item.progress)))}
                        />
                    ))}
                </Box>
            </Box>
        </>
    )
}

function Links({ title }: { title: MediaTitle }) {
    if (!title.providers.length && !title.trailerKey) return null
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, minHeight: 40 }}>
            <Box sx={{ minWidth: 0, fontSize: 14, lineHeight: 1.4 }}>
                {title.providers.length > 0 && (
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        Streaming on
                        {title.providers.slice(0, 3).map((name) => (
                            <ProviderLogo key={name} name={name} size={30} />
                        ))}
                    </Box>
                )}
            </Box>
            {title.trailerKey && (
                <Box
                    component="a"
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(title.trailerKey)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ ...actionButtonSx, flex: 'none', height: 40, paddingX: 1.5, color: 'inherit', textDecoration: 'none' }}>
                    <IconPlayerPlay size={17} fill={colors.primaryYellow} />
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

/** The lists you can add to: where it already is, and Add where it isn't. */
function YourLists({ lists, entries, onAdd }: { lists: WatchList[]; entries: WatchEntry[]; onAdd: (list: WatchList) => void }) {
    return (
        <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <SectionHead title="Your lists" />
            <Box sx={flatListSx}>
                {lists.map((l) => {
                    const entry = entries.find((e) => e.listId === l.id)
                    return (
                        <Box key={l.id} sx={{ minHeight: 56, boxSizing: 'border-box', padding: '8px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
                            <Box sx={{ minWidth: 0, fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{listName(l)}</Box>
                            {entry ? (
                                <Box sx={{ flexShrink: 0 }}>
                                    <SavedTag {...stateTag(entry)} />
                                </Box>
                            ) : (
                                <Box
                                    component="button"
                                    type="button"
                                    aria-label={`Add to ${listName(l)}`}
                                    onClick={() => onAdd(l)}
                                    sx={{ ...actionButtonSx, flex: 'none', height: 40, paddingX: 1.5, fontSize: 13, gap: 0.5 }}>
                                    <IconPlus size={15} stroke={2.4} />
                                    Add
                                </Box>
                            )}
                        </Box>
                    )
                })}
            </Box>
        </Box>
    )
}

export function TitleDetail({ item, saved, me, people, canEdit, isMember, addTo, entries, onChange, onRate, onAddTo }: {
    /** Not on this list → a blank To watch item around the title. */
    item: WatchItem
    saved: boolean
    /** The signed-in person; null while loading. */
    me: Person | null
    /** Everyone else on this list. */
    people: WatchPerson[]
    /** Whether you can change titles on this list. */
    canEdit: boolean
    isMember: boolean
    /** Your lists to offer; [] hides the section. */
    addTo: WatchList[]
    /** Where the title is on your lists. */
    entries: WatchEntry[]
    /** Adds the title to this list too, when it isn't there. */
    onChange: (state: WatchState) => void
    onRate: (rating: WatchRating | null) => void
    onAddTo: (list: WatchList) => void
}) {
    const { title, rating } = item
    // Movies are never "watching" (see isWatching)
    const status = item.status === 'watching' && title.mediaType === 'movie' ? 'to_watch' : item.status
    const statusRow = <Status item={item} saved={saved} canEdit={canEdit} onChange={onChange} onRate={onRate} />
    const followsEpisodes = saved && title.mediaType === 'tv' && status !== 'watched'
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, width: '100%', maxWidth: 450, padding: 2, boxSizing: 'border-box' }}>
            <Hero title={title}>
                {saved && status !== 'to_watch' && (
                    <Ratings
                        me={me}
                        value={rating}
                        people={people}
                        ratings={item.ratings}
                        onRate={isMember || rating ? onRate : undefined}
                    />
                )}
            </Hero>
            {!followsEpisodes && statusRow}
            {title.seasons.length > 0 && <Episodes item={item} onChange={canEdit ? onChange : undefined} />}
            {followsEpisodes && statusRow}
            {addTo.length > 0 && <YourLists lists={addTo} entries={entries} onAdd={onAddTo} />}
            <Links title={title} />
            {title.overview && <Box sx={{ fontSize: 14, lineHeight: 1.5 }}>{title.overview}</Box>}
            <Facts title={title} />
        </Box>
    )
}
