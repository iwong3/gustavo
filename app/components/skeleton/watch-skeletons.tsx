'use client'

import { Box } from '@mui/material'
import { usePathname } from 'next/navigation'

import { Bone, ChromeBox, TextBone } from 'components/skeleton/bones'
import { HAIRLINE } from 'components/watch/watch-bits'
import { useWatchViewStore } from 'components/watch/watch-view-store'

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

/** A row's cover and text lines. */
function RowBones({ poster, lines }: { poster: number; lines: number[] }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, padding: 1.25 }}>
            <Bone width={poster} height={poster * 1.5} />
            <Box sx={{ flex: 1 }}>
                {lines.map((w, i) => (
                    <TextBone key={i} fontSize={i ? 12 : 15} width={`${w}%`} />
                ))}
            </Box>
        </Box>
    )
}

const Chips = ({ widths }: { widths: number[] }) => (
    <Box sx={{ display: 'flex', gap: 0.75 }}>
        {widths.map((w, i) => (
            <ChromeBox key={i} width={w} height={36} sx={{ boxShadow: 'none', boxSizing: 'border-box' }} />
        ))}
    </Box>
)

export function WatchListSkeleton() {
    const watched = useWatchViewStore((s) => s.side === 'watched')
    if (watched) {
        return (
            <Box sx={columnSx}>
                <Chips widths={[45, 50, 43, 43]} />
                <TextBone fontSize={16} lineHeight={1.2} width={110} />
                {[0, 1, 2, 3].map((i) => (
                    <ChromeBox key={i}>
                        <RowBones poster={46} lines={[55, 35]} />
                    </ChromeBox>
                ))}
            </Box>
        )
    }
    return (
        <Box sx={columnSx}>
            <TextBone fontSize={16} lineHeight={1.2} width={80} />
            <Chips widths={[45, 72, 43]} />
            <ChromeBox sx={{ '& > * + *': { borderTop: HAIRLINE } }}>
                {[0, 1, 2, 3, 4].map((i) => (
                    <RowBones key={i} poster={54} lines={[50, 65, 40]} />
                ))}
            </ChromeBox>
        </Box>
    )
}

export function TitleDetailSkeleton() {
    return (
        <Box sx={{ ...columnSx, maxWidth: 450 }}>
            <Box sx={{ display: 'flex', gap: 2 }}>
                <Bone width={124} height={186} />
                <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 1 }}>
                    <TextBone fontSize={28} lineHeight={1.05} width="80%" />
                    <TextBone fontSize={14} width="50%" />
                    <TextBone fontSize={13} width="60%" />
                </Box>
            </Box>
            <ChromeBox height={44} />
            <ChromeBox height={70} />
            <Box>
                {[95, 100, 60].map((w) => (
                    <TextBone key={w} fontSize={14} width={`${w}%`} />
                ))}
            </Box>
        </Box>
    )
}

export function SearchSkeleton({ field = true }: { field?: boolean }) {
    const rows = (
        <ChromeBox sx={{ '& > * + *': { borderTop: HAIRLINE } }}>
            {[0, 1, 2, 3, 4].map((i) => (
                <RowBones key={i} poster={64} lines={[45, 30, 40]} />
            ))}
        </ChromeBox>
    )
    if (!field) return rows
    return (
        <Box sx={{ ...columnSx, maxWidth: 450 }}>
            <ChromeBox height={48} sx={{ boxSizing: 'border-box' }} />
        </Box>
    )
}

export function WatchRouteSkeleton() {
    const pathname = usePathname()
    if (pathname === '/gustavo/watch') return <WatchListSkeleton />
    if (pathname === '/gustavo/watch/new') return <SearchSkeleton />
    return <TitleDetailSkeleton />
}
