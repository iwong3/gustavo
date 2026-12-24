'use client'

/** One list on the Lists page: its covers on a strip of film you can swipe
 *  along, name and counts, its people, and the pin that makes Watch open on it. */
import { Box } from '@mui/material'
import { IconPencil, IconPin } from '@tabler/icons-react'
import Link from 'next/link'

import { cardSx, colors, pressIconSx, pressRowSx, watchColors } from '@/lib/colors'
import { canEditTitles, canManageList, listName } from '@/lib/watch/data'
import type { WatchItem, WatchList } from '@/lib/watch/types'
import { useProgressiveCount } from 'hooks/use-progressive-count'

import { Faces, HAIRLINE, LIST_TINT, listTintSx, plainButtonSx, Poster } from './watch-bits'

const COVER_WIDTH = 50

const HOLES = `url("data:image/svg+xml,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='15' height='7'><rect x='4' width='7' height='7' rx='2'/></svg>"
)}")`
/** The film's holes, in the list's colour. `round` fits whole ones to any width. */
const holesSx = { height: 7, backgroundColor: LIST_TINT, maskImage: HOLES, maskRepeat: 'round no-repeat', maskSize: '15px 7px' } as const

const iconButtonSx = {
    ...plainButtonSx,
    ...pressIconSx,
    width: 40,
    height: 44,
    flexShrink: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
} as const

export function ListCard({ list, items, href, pinned, onPin }: {
    list: WatchList
    items: WatchItem[]
    href: string
    /** Watch opens on it. */
    pinned: boolean
    onPin: () => void
}) {
    const name = listName(list)
    const watched = items.filter((i) => i.status === 'watched').length
    const counts = [
        !canEditTitles(list.role) && 'View only',
        `${items.length - watched} to watch`,
        watched > 0 && `${watched} watched`,
    ]
    // What's next first; a list of only watched titles still gets covers
    const covers = [...items.filter((i) => i.status !== 'watched'), ...items.filter((i) => i.status === 'watched')]
    const shown = covers.slice(0, useProgressiveCount(covers.length))
    return (
        <Box sx={{ ...cardSx, ...listTintSx(list.color), overflow: 'hidden' }}>
            <Box
                component={Link}
                href={href}
                prefetch={false}
                data-href={href}
                aria-label={name}
                sx={{
                    'display': 'block',
                    'overflowX': 'auto',
                    'overscrollBehaviorX': 'contain',
                    'scrollbarWidth': 'none',
                    '&::-webkit-scrollbar': { display: 'none' },
                    'color': 'inherit',
                    'textDecoration': 'none',
                    'backgroundColor': watchColors.film,
                    'borderBottom': HAIRLINE,
                    'transition': 'opacity 0.1s',
                    '&:active': { opacity: 0.85 },
                }}>
                {/* As long as its covers, holes and all, so the film itself moves */}
                <Box sx={{ width: 'max-content', minWidth: '100%', paddingY: '5px' }}>
                    <Box aria-hidden sx={holesSx} />
                    <Box
                        sx={{
                            height: COVER_WIDTH * 1.5 + 10,
                            boxSizing: 'border-box',
                            paddingX: 1,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75,
                        }}>
                        {shown.map((i) => (
                            <Poster key={i.slug} title={i.title} width={COVER_WIDTH} />
                        ))}
                        {covers.length === 0 && <Box sx={{ flex: 1, textAlign: 'center', fontSize: 13, color: watchColors.nightText }}>Nothing saved yet</Box>}
                    </Box>
                    <Box aria-hidden sx={holesSx} />
                </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', paddingRight: 0.5 }}>
                <Box
                    component={Link}
                    href={href}
                    prefetch={false}
                    data-href={href}
                    tabIndex={-1}
                    sx={{ ...pressRowSx, flex: 1, minWidth: 0, padding: '10px 8px 10px 12px', color: 'inherit', textDecoration: 'none' }}>
                    <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{name}</Box>
                    <Box sx={{ marginTop: 0.5, fontSize: 12, color: colors.primaryBrown }}>{counts.filter(Boolean).join(' · ')}</Box>
                </Box>
                <Faces people={list.participants} size={26} />
                <Box sx={{ width: 6, flexShrink: 0 }} />
                {canManageList(list.role) && (
                    <Box component={Link} href={`/gustavo/watch/lists/${list.id}/edit`} aria-label={`Edit ${name}`} sx={{ ...iconButtonSx, color: 'inherit' }}>
                        <IconPencil size={19} />
                    </Box>
                )}
                <Box component="button" type="button" aria-pressed={pinned} aria-label={`Open Watch on ${name}`} onClick={onPin} sx={iconButtonSx}>
                    <IconPin size={20} fill={pinned ? colors.primaryYellow : 'none'} style={{ opacity: pinned ? 1 : 0.45 }} />
                </Box>
            </Box>
        </Box>
    )
}
