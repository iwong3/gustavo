'use client'

/** Search results: one list, best match first, saved or not. Each row says
 *  where you already have it; Add shows only when you don't. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconList, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import Link from 'next/link'
import { useState } from 'react'

import { colors, hardShadow, pressRowSx, pressShadowSx, watchColors } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import { kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchEntry, WatchList } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useTitleHref } from 'hooks/use-watchlist'
import { localDateString } from 'utils/time'

import { flatListSx, HAIRLINE, plainButtonSx, Poster } from './watch-bits'
import { WhenWatched } from './when-watched'

type Tag = { Icon: typeof IconCheck; text: string }

export function stateTag(item: Pick<WatchEntry, 'slug' | 'status' | 'watchedOn'>): Tag {
    // Movies are never "watching" (see isWatching)
    if (item.status === 'watching' && item.slug.startsWith('tv-')) return { Icon: IconPlayerPlay, text: 'Watching' }
    if (item.status !== 'watched') return { Icon: IconBookmark, text: 'To watch' }
    if (!item.watchedOn) return { Icon: IconChecks, text: 'Watched' }
    const thisYear = item.watchedOn.slice(0, 4) === localDateString().slice(0, 4)
    const day = new Date(`${item.watchedOn}T12:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        ...(thisYear ? {} : { year: 'numeric' }),
    })
    return { Icon: IconChecks, text: `Watched ${day}` }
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
    onAdd?: (title: TitleSearchResult, watchedOn: string | null) => void
}) {
    const [asking, setAsking] = useState<string | null>(null)
    const titleHref = useTitleHref()
    const onPointerDown = usePressPrefetch(results[0] && titleHref(titleSlug(results[0])))
    return (
        <Box onPointerDown={onPointerDown} sx={flatListSx}>
            {results.map((t) => {
                const slug = titleSlug(t)
                const saved = yours.get(slug) ?? []
                const here = saved.find((e) => e.listId === listId)
                const tag = here ? stateTag(here) : elsewhereTag(saved, lists)
                const href = titleHref(slug)
                return (
                    <Box key={slug}>
                        <Box sx={{ display: 'flex', alignItems: 'center', paddingRight: 2 }}>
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
                                    padding: '10px 10px 10px 16px',
                                    color: 'inherit',
                                    textDecoration: 'none',
                                }}>
                                <Poster title={t} width={54} />
                                <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                    <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2 }}>{t.title}</Box>
                                    <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>
                                        {[kindText(t.mediaType), t.year, t.genres[0]].filter(Boolean).join(' · ')}
                                    </Box>
                                    {tag && <SavedTag {...tag} />}
                                </Box>
                            </Box>
                            {!here && onAdd && (
                                <Box
                                    component="button"
                                    type="button"
                                    aria-label={`Add ${t.title}`}
                                    onClick={() => (askWhen ? setAsking(asking === slug ? null : slug) : onAdd(t, null))}
                                    sx={{
                                        ...plainButtonSx,
                                        ...hardShadow,
                                        ...pressShadowSx,
                                        flexShrink: 0,
                                        height: 40,
                                        paddingX: 1.5,
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 0.5,
                                        borderRadius: '4px',
                                        fontSize: 13,
                                        fontWeight: 700,
                                        backgroundColor: asking === slug ? colors.primaryYellow : colors.primaryWhite,
                                    }}>
                                    <IconPlus size={15} stroke={2.4} />
                                    Add
                                </Box>
                            )}
                        </Box>
                        <AnimatedHeight>
                            {asking === slug && !here && onAdd && (
                                <Box sx={{ padding: '4px 16px 14px' }}>
                                    <WhenWatched
                                        start={saved.find((e) => e.status === 'watched')?.watchedOn}
                                        onCancel={() => setAsking(null)}
                                        onConfirm={(date) => onAdd(t, date)}
                                    />
                                </Box>
                            )}
                        </AnimatedHeight>
                    </Box>
                )
            })}
        </Box>
    )
}
