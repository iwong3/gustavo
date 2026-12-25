'use client'

/**
 * RatePrompt — after a title is marked watched from the list: a bar above the
 * dock with Undo and the three ratings. Rating is optional, so it leaves by
 * itself. Portaled to body (fixed UI inside #main-scroll is clipped on iOS).
 */
import { Box } from '@mui/material'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'

import { DOCK_SPACE } from '@/lib/bottom-dock'
import { cardSx, colors, pressTextSx } from '@/lib/colors'
import { safeSide } from '@/lib/layout'
import type { WatchRating } from '@/lib/watch/types'

import { plainButtonSx, RatingCells, studLineSx } from './watch-bits'

const DURATION_MS = 6000

export function RatePromptBar({ title, season, onRate, onUndo }: {
    title: string
    /** Only this season of it was finished. */
    season?: number
    onRate: (rating: WatchRating) => void
    onUndo: () => void
}) {
    return (
        <Box
            role="status"
            sx={{
                ...cardSx,
                ...studLineSx,
                'boxShadow': `3px 3px 0px ${colors.primaryBlack}`,
                'padding': '10px 16px',
                'display': 'flex',
                'flexDirection': 'column',
                'gap': 0.25,
                'animation': 'rateIn 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                '@keyframes rateIn': {
                    from: { opacity: 0, transform: 'translateY(12px)' },
                    to: { opacity: 1, transform: 'translateY(0)' },
                },
                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ fontSize: 14, minWidth: 0, lineHeight: 1.3 }}>
                    <b>{title}</b> {season ? `season ${season} finished` : 'marked watched'}
                </Box>
                <Box
                    component="button"
                    type="button"
                    onClick={onUndo}
                    sx={{ ...plainButtonSx, ...pressTextSx, height: 36, paddingX: 1, fontSize: 13, fontWeight: 700, textDecoration: 'underline' }}>
                    Undo
                </Box>
            </Box>
            <Box role="group" aria-label="Your rating" sx={{ display: 'flex', justifyContent: 'center', gap: 1.5 }}>
                <RatingCells value={null} onChange={(r) => r && onRate(r)} />
            </Box>
        </Box>
    )
}

export function RatePrompt({ askKey, onClose, ...bar }: {
    /** Changes with the title asked about, which restarts the clock. */
    askKey: string
    onClose: () => void
} & Parameters<typeof RatePromptBar>[0]) {
    useEffect(() => {
        const t = setTimeout(onClose, DURATION_MS)
        return () => clearTimeout(t)
    }, [askKey, onClose])

    return createPortal(
        <Box
            sx={{
                position: 'fixed',
                left: safeSide('left', 16),
                right: safeSide('right', 16),
                bottom: `calc(${DOCK_SPACE} + 12px)`,
                maxWidth: 450,
                marginX: 'auto',
                zIndex: 1400,
            }}>
            <RatePromptBar key={askKey} {...bar} />
        </Box>,
        document.body
    )
}
