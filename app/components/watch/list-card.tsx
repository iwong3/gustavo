'use client'

/** One list on the Lists page: its covers, name and counts, its people, and
 *  the pin that makes Watch open on it. */
import { Box } from '@mui/material'
import { IconPencil, IconPin } from '@tabler/icons-react'
import Link from 'next/link'

import { cardSx, colors, pressIconSx, pressRowSx } from '@/lib/colors'
import { canEditTitles, canManageList, listName } from '@/lib/watch/data'
import type { WatchItem, WatchList } from '@/lib/watch/types'

import { HAIRLINE, LIST_TINT, listTintSx, PersonIcon, plainButtonSx, Poster } from './watch-bits'

const COVERS = 8
const COVER_WIDTH = 50
const FACES = 3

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

function People({ people }: { people: WatchList['participants'] }) {
    const more = people.length - FACES
    return (
        <Box sx={{ 'display': 'flex', 'flexShrink': 0, '& > * + *': { marginLeft: '-7px' } }}>
            {people.slice(0, more > 0 ? FACES - 1 : FACES).map((p) => (
                <PersonIcon key={p.id} person={p} size={26} />
            ))}
            {more > 0 && (
                <PersonIcon person={{ firstName: '', initials: `+${more + 1}`, iconColor: colors.primaryWhite }} size={26} />
            )}
        </Box>
    )
}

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
    return (
        <Box sx={{ ...cardSx, ...listTintSx(list.color), overflow: 'hidden' }}>
            <Box
                component={Link}
                href={href}
                prefetch={false}
                data-href={href}
                aria-label={name}
                sx={{ ...pressRowSx, display: 'block', color: 'inherit', textDecoration: 'none' }}>
                <Box
                    sx={{
                        height: COVER_WIDTH * 1.5 + 16,
                        boxSizing: 'border-box',
                        padding: 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        overflow: 'hidden',
                        backgroundColor: LIST_TINT,
                        borderBottom: HAIRLINE,
                    }}>
                    {covers.slice(0, COVERS).map((i) => (
                        <Poster key={i.slug} title={i.title} width={COVER_WIDTH} />
                    ))}
                    {covers.length === 0 && <Box sx={{ flex: 1, textAlign: 'center', fontSize: 13 }}>Nothing saved yet</Box>}
                </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', paddingRight: 0.5 }}>
                <Box
                    component={Link}
                    href={href}
                    prefetch={false}
                    data-href={href}
                    tabIndex={-1}
                    sx={{ flex: 1, minWidth: 0, padding: '10px 8px 10px 12px', color: 'inherit', textDecoration: 'none' }}>
                    <Box sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{name}</Box>
                    <Box sx={{ marginTop: 0.5, fontSize: 12, color: colors.primaryBrown }}>{counts.filter(Boolean).join(' · ')}</Box>
                </Box>
                <People people={list.participants} />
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
