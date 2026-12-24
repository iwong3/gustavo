'use client'

import { Box } from '@mui/material'
import { type ReactNode, useEffect, useState } from 'react'

import { AnimatedHeight } from 'components/animated-height'

export const REVEAL_MS = 240
export const REVEAL_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

/**
 * Opens and closes a section, easing its height both ways. While it closes it
 * keeps showing what was in it, so the content slides away instead of
 * vanishing first; after that it's gone from the page. Content that changes
 * height while open eases too. Clips its content, like AnimatedHeight.
 */
export function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
    const [last, setLast] = useState<ReactNode>(null)
    if (open && last !== children) setLast(children)
    useEffect(() => {
        if (open) return
        // A little longer, so a slow phone gets to finish
        const t = setTimeout(() => setLast(null), REVEAL_MS + 80)
        return () => clearTimeout(t)
    }, [open])

    return (
        <Box
            inert={!open}
            sx={{
                'display': 'grid',
                'gridTemplateRows': open ? '1fr' : '0fr',
                'opacity': open ? 1 : 0,
                'transition': `grid-template-rows ${REVEAL_MS}ms ${REVEAL_EASE}, opacity ${REVEAL_MS}ms ease-out`,
                '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
            }}>
            <Box sx={{ minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
                {(open || last) && <AnimatedHeight>{open ? children : last}</AnimatedHeight>}
            </Box>
        </Box>
    )
}
