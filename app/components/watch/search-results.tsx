'use client'

/** Search results: one list, best match first, saved or not. Each row says
 *  where you already have it, and Add shows when this list doesn't. With several
 *  lists, adding opens a checkbox for each, and titles already here get the same
 *  button. From Watched, Add works like Watched on a title's page: it saves
 *  today and opens the ratings and the week. Either way the results stay up. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconList, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react'

import { colors } from '@/lib/colors'
import { canEditTitles, listName, onWatchlist } from '@/lib/watch/data'
import { dayText, kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchEntry, WatchList, WatchRating } from '@/lib/watch/types'
import { Reveal } from 'components/reveal'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useTapOutside } from 'hooks/use-tap-outside'
import { useToday } from 'hooks/use-today'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { ListChecks } from './list-checks'
import { giltStubSx } from './sign-line'
import { HAIRLINE, plainButtonSx, pressRoundSx, RatingCells, roundSx, Ticket, ticketListSx } from './watch-bits'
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
                ...giltStubSx,
                fontSize: 12,
                fontWeight: 500,
                lineHeight: '18px',
            }}>
            <Icon size={13} />
            {text}
        </Box>
    )
}

/** The title page's round button, at the end of a ticket: a plus, then `Icon`
 *  with what it's at under it. The whole end of the ticket is the tap target. */
function AddButton({ label, on, Icon, text, expanded, onClick }: {
    label: string
    /** It's added. */
    on: boolean
    Icon: typeof IconCheck
    text?: string
    /** It opens a panel under the ticket: whether that's open. */
    expanded?: boolean
    onClick: () => void
}) {
    return (
        <Box
            component="button"
            type="button"
            aria-label={label}
            aria-expanded={expanded}
            onClick={onClick}
            sx={{
                ...plainButtonSx,
                ...pressRoundSx,
                width: 68,
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
            }}>
            <Box sx={roundSx(on)}>
                {on ? <Icon size={21} stroke={2.2} /> : <IconPlus size={21} stroke={1.9} />}
            </Box>
            <Reveal open={!!text}>
                <Box sx={{ paddingTop: '5px', fontSize: 12, fontWeight: 700, lineHeight: '15px', textAlign: 'center' }}>{text}</Box>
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

export function SearchResults({ results, listId, yours, lists, onAdd, onList, log }: {
    results: TitleSearchResult[]
    /** The list being searched from. */
    listId: string
    /** Where each title is on your lists. */
    yours: Map<string, WatchEntry[]>
    lists: WatchList[]
    /** Missing = just looking at this list. */
    onAdd?: (title: TitleSearchResult) => void
    /** Puts a title on one of your lists, or takes it off. */
    onList?: (title: TitleSearchResult, list: WatchList, on: boolean) => void
    /** Adding goes to Watched instead. */
    log?: LogWatched
}) {
    const today = useToday()
    // Added to Watched from here, with your lists as they were before
    const [logged, setLogged] = useState<Record<string, WatchEntry[]>>({})
    const [open, setOpen] = useState<string | null>(null)
    const close = useCallback(() => setOpen(null), [])
    const editable = useMemo(() => lists.filter((l) => canEditTitles(l.role)), [lists])
    const current = editable.find((l) => l.id === listId)
    // With one list there's nothing to choose
    const choose = editable.length > 1 && current ? onList : undefined
    const titleHref = useTitleHref()
    const onPointerDown = usePressPrefetch(results[0] && titleHref(titleSlug(results[0])))
    return (
        <Box onPointerDown={onPointerDown} sx={ticketListSx}>
            {results.map((t) => {
                const slug = titleSlug(t)
                const saved = yours.get(slug) ?? []
                const here = saved.find((e) => e.listId === listId)
                const before = log && logged[slug]
                const logging = !!log && (!!before || !here)
                const opened = open === slug && (logging ? !!before : !!choose)
                // Its button says it, so the tag stays as it was
                const known = before ?? saved
                const tag = before ? elsewhereTag(before, lists) : here ? stateTag(here) : elsewhereTag(known, lists)
                // Not on the list yet for a moment, while a show's seasons load
                const day = here ? here.watchedOn : (known.find((e) => e.status === 'watched')?.watchedOn ?? today)
                // From the Watchlist side, being on a list means being on its
                // watchlist: something only watched there can still be added
                const added = !!here && (!!log || onWatchlist(here))
                const onLists = log ? saved : saved.filter(onWatchlist)
                const listCount = onLists.filter((e) => editable.some((l) => l.id === e.listId)).length
                const onButton = () => {
                    if (!logging) {
                        if (!choose || !current) return onAdd?.(t)
                        if (!added) choose(t, current, true)
                        return setOpen(added && opened ? null : slug)
                    }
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
                                logging ? (
                                    <AddButton
                                        label={!before ? `Add ${t.title}` : opened ? `${t.title}: not watched` : `${t.title}: change rating or date`}
                                        on={!!before}
                                        Icon={IconChecks}
                                        text={!before ? undefined : day ? dayText(day, today) : opened ? 'No date' : 'Watched'}
                                        expanded={opened}
                                        onClick={onButton}
                                    />
                                ) : (choose || (!added && onAdd)) && (
                                    <AddButton
                                        label={added ? `${t.title}: change lists` : `Add ${t.title}`}
                                        on={added}
                                        Icon={IconBookmark}
                                        text={added && listCount > 1 ? `${listCount} lists` : undefined}
                                        expanded={choose ? opened : undefined}
                                        onClick={onButton}
                                    />
                                )
                            }
                            below={
                                <Reveal open={opened}>
                                    {opened && !logging && choose && (
                                        <Box role="group" aria-label="Lists" sx={{ borderTop: HAIRLINE }}>
                                            <ListChecks lists={editable} entries={onLists} onToggle={(l, on) => choose(t, l, on)} />
                                        </Box>
                                    )}
                                    {opened && logging && (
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
