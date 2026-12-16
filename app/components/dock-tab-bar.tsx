'use client'

import { Box, Typography } from '@mui/material'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'

import { DOCK_GAP, DOCK_PAD, dockItemSx, dockShellSx } from '@/lib/bottom-dock'
import { colors, pressIconSx } from '@/lib/colors'

export type DockTab = {
    label: string
    href: string
    icon: React.ComponentType<{ size?: number; stroke?: number }>
}

// Every move takes the same time, however far
const PILL_MS = 240
// A gentle start and a soft landing
const BEZIER = [0.4, 0, 0.2, 1] as const
const PILL_EASE = `cubic-bezier(${BEZIER.join(', ')})`

/** PILL_EASE in JS — to know where an interrupted slide is right now */
const ease = (() => {
    const [x1, y1, x2, y2] = BEZIER
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by
    const sx = (t: number) => ((ax * t + bx) * t + cx) * t
    const sy = (t: number) => ((ay * t + by) * t + cy) * t
    return (x: number) => {
        if (x <= 0) return 0
        if (x >= 1) return 1
        let t = x
        for (let i = 0; i < 8; i++) {
            const dx = sx(t) - x
            const d = (3 * ax * t + 2 * bx) * t + cx
            if (Math.abs(dx) < 1e-5 || Math.abs(d) < 1e-6) break
            t = Math.min(1, Math.max(0, t - dx / d))
        }
        return sy(t)
    }
})()

/**
 * The tab bar inside the bottom dock. The active marker is ONE cream pill
 * that slides between tabs.
 *
 * At rest the pill sits on the active tab by plain CSS. A move is a Web
 * Animation of `translateX` in plain pixels, from the old spot to zero. It
 * used to be a CSS transition on `translateX(calc(i * (100% + 4px)))`, but a
 * box-size-dependent calc() transform can't always run on the compositor. It
 * then ran on the main thread, which the new route was busy rendering at that
 * moment, so it dropped frames: on far jumps the pill skipped across the tabs
 * in between, which read as flicker.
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

    const navRef = useRef<HTMLElement>(null)
    const pillRef = useRef<HTMLDivElement>(null)
    const prevIndexRef = useRef(index)
    // The slide in flight, if any, so a tap mid-slide starts the next one
    // from where the pill really is
    const runRef = useRef<{ from: number; to: number; anim: Animation } | null>(null)

    // Before paint: the pill has already jumped to the new tab (its CSS), so
    // the animation runs from the old spot back to zero offset
    useLayoutEffect(() => {
        const from = prevIndexRef.current
        prevIndexRef.current = index
        const nav = navRef.current
        const pill = pillRef.current
        if (from === index || !nav || !pill) return

        // Where the slide in flight (if any) has got to, read before cancelling
        const run = runRef.current
        const elapsed = run && run.anim.playState === 'running' ? Number(run.anim.currentTime) : null
        runRef.current = null
        pill.getAnimations().forEach((a) => a.cancel())
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

        const tabW = (nav.clientWidth - 2 * DOCK_PAD - (n - 1) * DOCK_GAP) / n
        const xOf = (i: number) => DOCK_PAD + i * (tabW + DOCK_GAP)
        const startX =
            run && elapsed !== null && Number.isFinite(elapsed)
                ? run.from + (run.to - run.from) * ease(elapsed / PILL_MS)
                : xOf(from)
        const endX = xOf(index)

        const anim = pill.animate(
            [{ transform: `translateX(${startX - endX}px)` }, { transform: 'translateX(0px)' }],
            { duration: PILL_MS, easing: PILL_EASE },
        )
        runRef.current = { from: startX, to: endX, anim }
    }, [index, n])

    // Resting geometry, in CSS so it tracks the dock's width with no JS
    const tabW = `((100% - ${2 * DOCK_PAD + (n - 1) * DOCK_GAP}px) / ${n})`

    return (
        <Box component="nav" ref={navRef} sx={dockShellSx}>
            <Box
                aria-hidden
                ref={pillRef}
                // Inline, not sx: an sx value per index makes emotion inject a
                // class on the first tap to each tab (a whole-document style
                // recalc on the slide's first frames)
                style={{ left: `calc(${DOCK_PAD}px + ${index} * (${tabW} + ${DOCK_GAP}px))` }}
                sx={{
                    position: 'absolute',
                    top: DOCK_PAD,
                    bottom: DOCK_PAD,
                    width: `calc(${tabW})`,
                    borderRadius: '9px',
                    backgroundColor: colors.secondaryYellow,
                    // Own layer up front, so the first frame doesn't wait on promotion
                    willChange: 'transform',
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
