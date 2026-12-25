'use client'

import { Box } from '@mui/material'
import { usePathname } from 'next/navigation'
import type { ComponentProps } from 'react'

import { Bone, ChromeBox, TextBone } from 'components/skeleton/bones'
import { FormSkeleton } from 'components/skeleton/form-skeleton'
import { colors, watchColors } from '@/lib/colors'
import { LitFrame, Marquee } from 'components/watch/marquee'
import { TheaterScreen } from 'components/watch/theater'
import { littleSignSx, playbillSx, STUD_LINE_PADDING, studLineSx, ticketListSx } from 'components/watch/watch-bits'
import { useWatchViewStore } from 'components/watch/watch-view-store'
import { WatchedKindSwitch } from 'components/watch/watched-kind-switch'

// Loading placeholders for Watch, mirroring the loaded pages. Used by
// watch/loading.tsx (WatchRouteSkeleton) and the pages' own loading states.

const columnSx = {
    display: 'flex',
    flexDirection: 'column',
    gap: 2,
    width: '100%',
    boxSizing: 'border-box',
    padding: 2,
} as const

/** Text straight on the dark wall. */
const WallBone = ({ sx, ...bone }: ComponentProps<typeof TextBone>) => (
    <TextBone {...bone} sx={{ '& .MuiSkeleton-root': { backgroundColor: `${watchColors.wallText}33` }, ...sx } as ComponentProps<typeof TextBone>['sx']} />
)

/** A row's cover and text lines. */
function RowBones({ poster, lines }: { poster: number; lines: number[] }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, padding: STUD_LINE_PADDING }}>
            <Bone width={poster} height={poster * 1.5} />
            <Box sx={{ flex: 1 }}>
                {lines.map((w, i) => (
                    <TextBone key={i} fontSize={i ? 12 : 15} width={`${w}%`} />
                ))}
            </Box>
        </Box>
    )
}

/** The search field, and its filter button. */
const FieldBones = () => (
    <Box sx={{ display: 'flex', gap: 1 }}>
        <ChromeBox height={44} sx={{ ...littleSignSx, boxSizing: 'border-box', flex: 1 }} />
        <ChromeBox width={44} height={44} sx={{ ...littleSignSx, boxSizing: 'border-box' }} />
    </Box>
)

export function WatchListSkeleton() {
    const watched = useWatchViewStore((s) => s.side === 'watched')
    const kind = useWatchViewStore((s) => s.watched.kind)
    if (watched) {
        return (
            <Box sx={columnSx}>
                <FieldBones />
                <WatchedKindSwitch kind={kind} />
                <WallBone fontSize={16} lineHeight={1.2} width={110} />
                <SearchSkeleton />
            </Box>
        )
    }
    return (
        <Box sx={columnSx}>
            <FieldBones />
            <Marquee title="Coming soon" kind="low">
                <Box sx={{ padding: '14px 12px' }}>
                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '73px 12px', paddingBottom: '55px' }}>
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                            <LitFrame key={i} glow={false}>
                                <Box sx={{ aspectRatio: '2 / 3', backgroundColor: colors.primaryYellow, opacity: 0.25 }} />
                            </LitFrame>
                        ))}
                    </Box>
                </Box>
            </Marquee>
        </Box>
    )
}

export function TitleDetailSkeleton() {
    return (
        <Box sx={{ ...columnSx, maxWidth: 450 }}>
            {/* The trailer, with the cover over the seats below it */}
            <TheaterScreen>
                <Box sx={{ backgroundColor: watchColors.film }}>
                    <Bone width="auto" height="auto" sx={{ aspectRatio: '2 / 1', borderRadius: 0 }} />
                </Box>
            </TheaterScreen>
            <Box sx={{ display: 'flex', gap: 2 }}>
                <ChromeBox width={100} height={150} sx={{ position: 'relative', flexShrink: 0, boxSizing: 'border-box', marginTop: '-52px', marginLeft: '14px', backgroundColor: watchColors.film }} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 0.5 }}>
                    <WallBone fontSize={28} lineHeight={1.05} width="80%" />
                    <WallBone fontSize={14} width="50%" />
                    <WallBone fontSize={13} width="60%" />
                </Box>
            </Box>
            <Box sx={{ display: 'flex', gap: 1.75 }}>
                {[0, 1].map((i) => (
                    <Box key={i} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '7px' }}>
                        <ChromeBox width={44} height={44} sx={{ boxSizing: 'border-box', borderRadius: '50%', backgroundColor: watchColors.film }} />
                        <WallBone fontSize={12} width={50} />
                    </Box>
                ))}
            </Box>
            <Box>
                {[95, 100, 60].map((w) => (
                    <WallBone key={w} fontSize={14} width={`${w}%`} />
                ))}
            </Box>
        </Box>
    )
}

/** Title cards: watched ones, and the first search results. */
export function SearchSkeleton() {
    return (
        <Box sx={ticketListSx}>
            {[0, 1, 2, 3, 4].map((i) => (
                <ChromeBox key={i} sx={studLineSx}>
                    <RowBones poster={46} lines={[45, 30, 40]} />
                </ChromeBox>
            ))}
        </Box>
    )
}

export function WatchListsSkeleton() {
    return (
        <Box sx={{ ...columnSx, gap: 1.5 }}>
            <WallBone fontSize={16} lineHeight={1.2} width={80} />
            {[0, 1].map((i) => (
                <ChromeBox key={i}>
                    <Box sx={{ height: 110, boxSizing: 'border-box', display: 'flex', alignItems: 'center', gap: 0.75, paddingX: 1, overflow: 'hidden', backgroundColor: watchColors.film }}>
                        {[0, 1, 2, 3, 4, 5].map((n) => (
                            <Bone key={n} width={50} height={75} />
                        ))}
                    </Box>
                    <Box sx={{ padding: '10px 12px' }}>
                        <TextBone fontSize={15} lineHeight={1.2} width={110} />
                        <TextBone fontSize={12} width={150} sx={{ marginTop: 0.5 }} />
                    </Box>
                </ChromeBox>
            ))}
        </Box>
    )
}

export function WatchRouteSkeleton() {
    const pathname = usePathname()
    if (pathname === '/gustavo/watch/lists') return <WatchListsSkeleton />
    if (/^\/gustavo\/watch\/lists\/(?:new|\d+\/edit)$/.test(pathname)) {
        return <Box sx={playbillSx}><FormSkeleton fields={['field', { block: 88 }, 'field', { block: 120 }]} /></Box>
    }
    if (pathname === '/gustavo/watch' || pathname.startsWith('/gustavo/watch/lists/')) return <WatchListSkeleton />
    return <TitleDetailSkeleton />
}
