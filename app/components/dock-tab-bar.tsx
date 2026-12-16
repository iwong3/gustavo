'use client'

import { Box, Typography } from '@mui/material'
import Link from 'next/link'
import { useState } from 'react'

import { DOCK_GAP, DOCK_PAD, dockItemSx, dockShellSx } from '@/lib/bottom-dock'
import { colors, pressIconSx } from '@/lib/colors'

export type DockTab = {
    label: string
    href: string
    icon: React.ComponentType<{ size?: number; stroke?: number }>
}

// Snappy: most of the travel happens in the first ~100ms, then it settles
const PILL_EASE = 'cubic-bezier(0.2, 0.9, 0.3, 1)'
const PILL_MS = 240

/**
 * The tab bar inside the bottom dock. The active marker is ONE cream pill
 * that slides between tabs (a transform, so it stays on the compositor).
 *
 * It moves the moment a tab is tapped, not when the route has loaded: a tap
 * sets a pending target that wins until `activeHref` next changes (the
 * navigation landing, or a back swipe), which clears it.
 */
export function DockTabBar({
    tabs,
    activeHref,
    onTabClick,
}: {
    tabs: DockTab[]
    activeHref: string
    /** Runs first; call preventDefault() to keep the tap (e.g. scroll-to-top). */
    onTabClick?: (e: React.MouseEvent, href: string) => void
}) {
    const [pending, setPending] = useState<string | null>(null)
    // Reset the optimistic target whenever the real active tab changes
    // (adjust-state-during-render, not an effect: no frame with a stale pill)
    const [prevActive, setPrevActive] = useState(activeHref)
    if (prevActive !== activeHref) {
        setPrevActive(activeHref)
        setPending(null)
    }

    const shown = pending ?? activeHref
    const index = Math.max(0, tabs.findIndex((t) => t.href === shown))
    const n = tabs.length

    return (
        <Box component="nav" sx={dockShellSx}>
            {/* The sliding pill — one tab wide, moved by whole tab+gap steps */}
            <Box
                aria-hidden
                sx={{
                    'position': 'absolute',
                    'top': DOCK_PAD,
                    'bottom': DOCK_PAD,
                    'left': DOCK_PAD,
                    'width': `calc((100% - ${2 * DOCK_PAD + (n - 1) * DOCK_GAP}px) / ${n})`,
                    'borderRadius': '9px',
                    'backgroundColor': colors.secondaryYellow,
                    'transform': `translateX(calc(${index} * (100% + ${DOCK_GAP}px)))`,
                    'transition': `transform ${PILL_MS}ms ${PILL_EASE}`,
                    '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
                }}
            />
            {tabs.map((tab, i) => {
                const isActive = i === index
                const Icon = tab.icon
                return (
                    <Box
                        key={tab.href}
                        component={Link}
                        href={tab.href}
                        aria-current={tab.href === activeHref ? 'page' : undefined}
                        onClick={(e: React.MouseEvent) => {
                            onTabClick?.(e, tab.href)
                            if (e.defaultPrevented) return
                            setPending(tab.href === activeHref ? null : tab.href)
                        }}
                        // pressIconSx first: dockItemSx's transition (color +
                        // the press's transform) must win over its transform-only one
                        sx={{ ...pressIconSx, ...dockItemSx(isActive) }}>
                        <Icon size={22} stroke={isActive ? 2 : 1.75} />
                        <Typography
                            sx={{
                                fontSize: 11,
                                fontWeight: isActive ? 700 : 500,
                                lineHeight: 1,
                            }}>
                            {tab.label}
                        </Typography>
                    </Box>
                )
            })}
        </Box>
    )
}
