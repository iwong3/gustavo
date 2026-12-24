'use client'

/** Search results: one list, best match first, saved or not. Each row says
 *  where you already have it; Add shows only when you don't. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconList, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import { useState } from 'react'

import { colors, watchColors } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import { kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchEntry, WatchList } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { HAIRLINE, StubButton, Ticket, ticketListSx, ticketPanelSx } from './watch-bits'
import { WhenWatched } from './when-watched'

/** `watched` null = add to To watch; its `on` null = watched, but no date. */
export type OnAddTitle = (title: TitleSearchResult, watched: { on: string | null } | null) => void

type Tag = { Icon: typeof IconCheck; text: string }

/** "Dec 3", or "Dec 3, 2025" for another year. */
export function dayText(date: string): string {
    const thisYear = date.slice(0, 4) === localDateString().slice(0, 4)
    return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        ...(thisYear ? {} : { year: 'numeric' }),
    })
}

export function stateTag(item: Pick<WatchEntry, 'slug' | 'status' | 'watchedOn'>): Tag {
    // Movies are never "watching" (see isWatching)
    if (item.status === 'watching' && item.slug.startsWith('tv-')) return { Icon: IconPlayerPlay, text: 'Watching' }
    if (item.status !== 'watched') return { Icon: IconBookmark, text: 'To watch' }
    if (!item.watchedOn) return { Icon: IconChecks, text: 'Watched' }
    return { Icon: IconChecks, text: `Watched ${dayText(item.watchedOn)}` }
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

export function SearchResults({ results, listId, yours, lists, askWhen, onAdd }: {
    results: TitleSearchResult[]
    /** The list being searched from. */
    listId: string
    /** Where each title is on your lists. */
    yours: Map<string, WatchEntry[]>
    lists: WatchList[]
    /** Adding to Watched: ask for the date first. */
    askWhen: boolean
    /** Missing = just looking at this list. */
    onAdd?: OnAddTitle
}) {
    const [asking, setAsking] = useState<string | null>(null)
    const titleHref = useTitleHref()
    const onPointerDown = usePressPrefetch(results[0] && titleHref(titleSlug(results[0])))
    return (
        <Box onPointerDown={onPointerDown} sx={ticketListSx}>
            {results.map((t) => {
                const slug = titleSlug(t)
                const saved = yours.get(slug) ?? []
                const here = saved.find((e) => e.listId === listId)
                const tag = here ? stateTag(here) : elsewhereTag(saved, lists)
                const href = titleHref(slug)
                return (
                    <Ticket
                        key={slug}
                        href={href}
                        title={t}
                        stub={
                            !here && onAdd && (
                                <StubButton
                                    on={asking === slug}
                                    label={`Add ${t.title}`}
                                    expanded={askWhen ? asking === slug : undefined}
                                    onClick={() => (askWhen ? setAsking(asking === slug ? null : slug) : onAdd(t, null))}>
                                    <IconPlus size={20} stroke={2.2} />
                                    Add
                                </StubButton>
                            )
                        }
                        below={
                            <AnimatedHeight>
                                {asking === slug && !here && onAdd && (
                                    <Box sx={ticketPanelSx}>
                                        <WhenWatched
                                            start={saved.find((e) => e.status === 'watched')?.watchedOn}
                                            onCancel={() => setAsking(null)}
                                            onConfirm={(date) => onAdd(t, { on: date })}
                                        />
                                    </Box>
                                )}
                            </AnimatedHeight>
                        }>
                        <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>
                            {[kindText(t.mediaType), t.year, t.genres[0]].filter(Boolean).join(' · ')}
                        </Box>
                        {tag && <SavedTag {...tag} />}
                    </Ticket>
                )
            })}
        </Box>
    )
}
