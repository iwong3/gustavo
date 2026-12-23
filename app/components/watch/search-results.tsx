'use client'

/** Search results: one list, best match first, saved or not. Each row says
 *  where you already have it; Add shows only when you don't. */
import { Box } from '@mui/material'
import { IconBookmark, IconCheck, IconChecks, IconPlayerPlay, IconPlus } from '@tabler/icons-react'
import Link from 'next/link'
import { useState } from 'react'

import { colors, hardShadow, pressRowSx, pressShadowSx, watchColors } from '@/lib/colors'
import { isWatching, kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchItem } from '@/lib/watch/types'
import { AnimatedHeight } from 'components/animated-height'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { localDateString } from 'utils/time'

import { flatListSx, HAIRLINE, plainButtonSx, Poster } from './watch-bits'
import { WhenWatched } from './when-watched'

const resultHref = (t: TitleSearchResult) => `/gustavo/watch/${titleSlug(t)}`

function whereSaved(item: WatchItem): { Icon: typeof IconCheck; text: string } {
    if (isWatching(item)) return { Icon: IconPlayerPlay, text: 'Watching' }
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

function SavedTag({ item }: { item: WatchItem }) {
    const { Icon, text } = whereSaved(item)
    return (
        <Box
            sx={{
                alignSelf: 'flex-start',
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

export function SearchResults({ results, bySlug, askWhen, onAdd }: {
    results: TitleSearchResult[]
    bySlug: Map<string, WatchItem>
    /** Adding to Watched: ask for the date first. */
    askWhen: boolean
    onAdd: (title: TitleSearchResult, watchedOn: string | null) => void
}) {
    const [asking, setAsking] = useState<string | null>(null)
    const onPointerDown = usePressPrefetch(results[0] && resultHref(results[0]))
    return (
        <Box onPointerDown={onPointerDown} sx={flatListSx}>
            {results.map((t) => {
                const slug = titleSlug(t)
                const item = bySlug.get(slug)
                const href = resultHref(t)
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
                                    {item && <SavedTag item={item} />}
                                </Box>
                            </Box>
                            {!item && (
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
                            {asking === slug && !item && (
                                <Box sx={{ padding: '4px 16px 14px' }}>
                                    <WhenWatched onCancel={() => setAsking(null)} onConfirm={(date) => onAdd(t, date)} />
                                </Box>
                            )}
                        </AnimatedHeight>
                    </Box>
                )
            })}
        </Box>
    )
}
