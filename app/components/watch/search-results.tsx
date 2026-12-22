'use client'

import { Box } from '@mui/material'
import Link from 'next/link'

import { colors, hardShadow, pressRowSx, pressShadowSx } from '@/lib/colors'
import { kindText } from '@/lib/watch/list'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchItem } from '@/lib/watch/types'
import { usePressPrefetch } from 'hooks/use-press-prefetch'

import { listCardSx, plainButtonSx, Poster } from './watch-bits'

/** ?from=search: back returns to the results. */
const resultHref = (t: TitleSearchResult) => `/gustavo/watch/${titleSlug(t)}?from=search`

const STATUS_TEXT = { to_watch: 'Saved', watching: 'Watching', watched: 'Watched' } as const

const actionSx = {
    ...hardShadow,
    ...pressShadowSx,
    flexShrink: 0,
    width: 82,
    height: 44,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '4px',
    fontSize: 13,
    fontWeight: 700,
} as const

export function SearchResults({ results, bySlug, onSave, onRemove }: {
    results: TitleSearchResult[]
    bySlug: Map<string, WatchItem>
    onSave: (title: TitleSearchResult) => void
    onRemove: (item: WatchItem) => void
}) {
    const onPointerDown = usePressPrefetch(results[0] && resultHref(results[0]))
    return (
        <Box onPointerDown={onPointerDown} sx={listCardSx}>
            {results.map((t) => {
                const item = bySlug.get(titleSlug(t))
                const href = resultHref(t)
                return (
                    <Box key={titleSlug(t)} sx={{ display: 'flex', alignItems: 'center', paddingRight: 1.5 }}>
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
                                padding: 1.25,
                                color: 'inherit',
                                textDecoration: 'none',
                            }}>
                            <Poster title={t} width={64} />
                            <Box sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                                <Box sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.2 }}>{t.title}</Box>
                                <Box sx={{ fontSize: 13 }}>
                                    {[kindText(t.mediaType), t.year].filter(Boolean).join(' · ')}
                                </Box>
                                {t.genres.length > 0 && (
                                    <Box sx={{ fontSize: 12, color: colors.primaryBrown }}>
                                        {t.genres.slice(0, 2).join(', ')}
                                    </Box>
                                )}
                            </Box>
                        </Box>
                        {item && item.status !== 'to_watch' ? (
                            // Un-saving here would drop its rating and progress — open it instead
                            <Box
                                component={Link}
                                href={href}
                                prefetch={false}
                                data-href={href}
                                sx={{ ...actionSx, backgroundColor: colors.primaryYellow, color: 'inherit', textDecoration: 'none' }}>
                                {STATUS_TEXT[item.status]}
                            </Box>
                        ) : (
                            <Box
                                component="button"
                                type="button"
                                aria-pressed={!!item}
                                aria-label={`${item ? 'Remove' : 'Save'} ${t.title}`}
                                onClick={() => (item ? onRemove(item) : onSave(t))}
                                sx={{
                                    ...plainButtonSx,
                                    ...actionSx,
                                    backgroundColor: item ? colors.primaryYellow : colors.primaryWhite,
                                }}>
                                {item ? STATUS_TEXT.to_watch : 'Save'}
                            </Box>
                        )}
                    </Box>
                )
            })}
        </Box>
    )
}
