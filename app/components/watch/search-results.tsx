'use client'

/** Search results: one list, best match first, saved or not. Each row says
 *  where you already have it; Add shows only when you don't. From Watched, Add
 *  works like Watched on a title's page: it saves today and opens the ratings
 *  and the week, and the next title can be added right after. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconList, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import { type ReactNode, useCallback, useRef, useState } from 'react'

import { colors, pressIconSx, watchColors } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import { dayText, kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchEntry, WatchList, WatchRating } from '@/lib/watch/types'
import { Reveal } from 'components/reveal'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useTapOutside } from 'hooks/use-tap-outside'
import { useToday } from 'hooks/use-today'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { HAIRLINE, plainButtonSx, RatingCells, roundSx, Ticket, ticketListSx } from './watch-bits'
import { WhenWatched } from './when-watched'

/** Adding to Watched, from the results. */
export type LogWatched = {
    /** Adds it, or changes the day; null = no date. */
    onWatched: (title: TitleSearchResult, on: string | null) => void
    /** Not watched after all: your lists as they were. */
    onTakeBack: (title: TitleSearchResult, before: WatchEntry[]) => void
    onRate: (title: TitleSearchResult, rating: WatchRating | null) => void
    /** Yours, by slug. */
    ratings: Map<string, WatchRating | null>
}

type Tag = { Icon: typeof IconCheck; text: string }

export function stateTag(item: Pick<WatchEntry, 'slug' | 'status' | 'watchedOn'>): Tag {
    // Movies are never "watching" (see isWatching)
    if (item.status === 'watching' && item.slug.startsWith('tv-')) return { Icon: IconPlayerPlay, text: 'Watching' }
    if (item.status !== 'watched') return { Icon: IconBookmark, text: 'To watch' }
    if (!item.watchedOn) return { Icon: IconChecks, text: 'Watched' }
    return { Icon: IconChecks, text: `Watched ${dayText(item.watchedOn, localDateString())}` }
}

/** Not here, but on another list of yours: which, and whether you've seen it. */
function elsewhereTag(entries: WatchEntry[], lists: WatchList[]): Tag | null {
    const entry = entries.find((e) => e.status === 'watched') ?? entries[0]
    const list = entry && lists.find((l) => l.id === entry.listId)
    if (!list) return null
    const name = entries.length > 1 ? `${listName(list)} +${entries.length - 1}` : listName(list)
    return { Icon: IconList, text: entry.status === 'watched' ? `${name} · ${stateTag(entry).text}` : name }
}

export function SavedTag({ Icon, text }: Tag) {
    return (
        <Box
            sx={{
                alignSelf: 'flex-start',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 0.5,
                padding: '2px 7px',
                border: HAIRLINE,
                borderRadius: '3px',
                backgroundColor: watchColors.tint,
                fontSize: 12,
                fontWeight: 500,
            }}>
            <Icon size={13} />
            {text}
        </Box>
    )
}

/** The title page's round button, at the end of a ticket: a plus, then a check
 *  with the day under it. The whole end of the ticket is the tap target. */
function AddButton({ label, day, expanded, onClick }: {
    label: string
    /** Once it's added. */
    day?: string
    /** It opens a panel under the ticket: whether that's open. */
    expanded?: boolean
    onClick: () => void
}) {
    const added = day !== undefined
    return (
        <Box
            component="button"
            type="button"
            aria-label={label}
            aria-expanded={expanded}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                ...pressIconSx,
                width: 68,
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
            <Box sx={roundSx(added)}>
                {added ? <IconChecks size={21} stroke={2.2} /> : <IconPlus size={21} stroke={1.9} />}
            </Box>
            <Reveal open={added}>
                <Box sx={{ paddingTop: '3px', fontSize: 12, fontWeight: 700, lineHeight: '15px', textAlign: 'center' }}>{day}</Box>
            </Reveal>
        </Box>
    )
}

/** Watches for taps outside the ticket that's open. */
function OpenTicket({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null)
    useTapOutside(ref, open, onClose)
    return <div ref={ref}>{children}</div>
}

export function SearchResults({ results, listId, yours, lists, onAdd, log }: {
    results: TitleSearchResult[]
    /** The list being searched from. */
    listId: string
    /** Where each title is on your lists. */
    yours: Map<string, WatchEntry[]>
    lists: WatchList[]
    /** Missing = just looking at this list. */
    onAdd?: (title: TitleSearchResult) => void
    /** Adding goes to Watched instead. */
    log?: LogWatched
}) {
    const today = useToday()
    // Added to Watched from here, with your lists as they were before
    const [logged, setLogged] = useState<Record<string, WatchEntry[]>>({})
    const [open, setOpen] = useState<string | null>(null)
    const close = useCallback(() => setOpen(null), [])
    const titleHref = useTitleHref()
    const onPointerDown = usePressPrefetch(results[0] && titleHref(titleSlug(results[0])))
    return (
        <Box onPointerDown={onPointerDown} sx={ticketListSx}>
            {results.map((t) => {
                const slug = titleSlug(t)
                const saved = yours.get(slug) ?? []
                const here = saved.find((e) => e.listId === listId)
                const before = log && logged[slug]
                const opened = !!before && open === slug
                // Its button says it, so the tag stays as it was
                const known = before ?? saved
                const tag = before ? elsewhereTag(before, lists) : here ? stateTag(here) : elsewhereTag(known, lists)
                // Not on the list yet for a moment, while a show's seasons load
                const day = here ? here.watchedOn : (known.find((e) => e.status === 'watched')?.watchedOn ?? today)
                const onButton = () => {
                    if (!log) return onAdd?.(t)
                    if (before && !opened) return setOpen(slug)
                    if (before) {
                        setLogged((l) => Object.fromEntries(Object.entries(l).filter(([key]) => key !== slug)))
                        setOpen(null)
                        return log.onTakeBack(t, before)
                    }
                    setLogged((l) => ({ ...l, [slug]: saved }))
                    setOpen(slug)
                    // Seen it on another list: that's when, not today
                    const seen = saved.find((e) => e.status === 'watched')
                    log.onWatched(t, seen ? seen.watchedOn : today)
                }
                return (
                    <OpenTicket key={slug} open={opened} onClose={close}>
                        <Ticket
                            href={titleHref(slug)}
                            title={t}
                            action={
                                (before || (!here && (onAdd || log))) && (
                                    <AddButton
                                        label={!before ? `Add ${t.title}` : opened ? `${t.title}: not watched` : `${t.title}: change rating or date`}
                                        day={!before ? undefined : day ? dayText(day, today) : opened ? 'No date' : 'Watched'}
                                        expanded={log ? opened : undefined}
                                        onClick={onButton}
                                    />
                                )
                            }
                            below={
                                <Reveal open={opened}>
                                    {opened && log && (
                                        <>
                                            <Box role="group" aria-label="Rating" sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, paddingY: 0.5, borderTop: HAIRLINE }}>
                                                <RatingCells value={log.ratings.get(slug) ?? null} onChange={(r) => log.onRate(t, r)} />
                                            </Box>
                                            <Box sx={{ borderTop: HAIRLINE }}>
                                                <WhenWatched flush start={day} onPick={(on) => log.onWatched(t, on)} />
                                            </Box>
                                        </>
                                    )}
                                </Reveal>
                            }>
                            <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>
                                {[kindText(t.mediaType), t.year, t.genres[0]].filter(Boolean).join(' · ')}
                            </Box>
                            {tag && <SavedTag {...tag} />}
                        </Ticket>
                    </OpenTicket>
                )
            })}
        </Box>
    )
}
