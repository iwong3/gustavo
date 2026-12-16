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

// Every move takes the same time, however far.
const PILL_MS = 240
// On a jump of 2+ tabs the back edge starts this share of the time late and
// the front edge lands this much early, so the pill stretches into one shape
// that sweeps across instead of blinking past each tab in 3-4 frames
// (which read as a flicker). One-tab moves keep a plain slide.
const STRETCH_LAG = 0.3
const RADIUS = 9
const CAP = 2 * RADIUS
// Keyframe samples per slide (the edges follow separate curves, so the
// shapes are precomputed rather than left to one CSS easing)
const STEPS = 24

/** cubic-bezier(0.4, 0, 0.2, 1): a gentle start and a soft landing */
const ease = (() => {
    const [x1, y1, x2, y2] = [0.4, 0, 0.2, 1]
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
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

type Edges = { l: number; r: number }

/**
 * The tab bar inside the bottom dock. The active marker is a cream pill that
 * slides between tabs, built from three solid pieces — two rounded caps and
 * a plain middle — so it can stretch without squashing its corners. At rest
 * the pieces sit at the active tab by plain CSS; a move runs one Web
 * Animation per piece (transforms only, so it stays on the compositor).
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
    const leftRef = useRef<HTMLDivElement>(null)
    const midRef = useRef<HTMLDivElement>(null)
    const rightRef = useRef<HTMLDivElement>(null)
    const prevIndexRef = useRef(index)
    // The slide in flight, if any: where its edges are at a given moment,
    // so a tap mid-slide starts the next one from where the pill really is
    const runRef = useRef<{ edgesAt: (now: number) => Edges; done: number } | null>(null)

    // Before paint: the pieces have already jumped to the new tab (their
    // CSS), so each animation runs from the old spot back to zero offset
    useLayoutEffect(() => {
        const from = prevIndexRef.current
        prevIndexRef.current = index
        if (from === index) return
        const nav = navRef.current
        const pieces = [leftRef.current, midRef.current, rightRef.current]
        if (!nav || pieces.some((p) => !p)) return
        const [left, mid, right] = pieces as HTMLDivElement[]

        const now = performance.now()
        const run = runRef.current
        runRef.current = null
        for (const p of pieces) p?.getAnimations().forEach((a) => a.cancel())
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

        const tabW = (nav.clientWidth - 2 * DOCK_PAD - (n - 1) * DOCK_GAP) / n
        const edgesOf = (i: number): Edges => {
            const l = DOCK_PAD + i * (tabW + DOCK_GAP)
            return { l, r: l + tabW }
        }
        const start = run && now < run.done ? run.edgesAt(now) : edgesOf(from)
        const end = edgesOf(index)
        const goingRight = end.l > start.l
        const lag = Math.abs(end.l - start.l) > tabW + DOCK_GAP + 1 ? STRETCH_LAG : 0

        const edgesAt = (t: number): Edges => {
            const lead = ease(clamp01(t / (1 - lag)))
            const trail = ease(clamp01((t - lag) / (1 - lag)))
            const pl = goingRight ? trail : lead
            const pr = goingRight ? lead : trail
            return {
                l: start.l + (end.l - start.l) * pl,
                r: start.r + (end.r - start.r) * pr,
            }
        }
        runRef.current = {
            edgesAt: (at) => edgesAt(clamp01((at - now) / PILL_MS)),
            done: now + PILL_MS,
        }

        const frames = Array.from({ length: STEPS + 1 }, (_, k) => edgesAt(k / STEPS))
        const opts: KeyframeAnimationOptions = { duration: PILL_MS, easing: 'linear' }
        left.animate(
            frames.map((e) => ({ transform: `translateX(${e.l - end.l}px)` })),
            opts,
        )
        right.animate(
            frames.map((e) => ({ transform: `translateX(${e.r - end.r}px)` })),
            opts,
        )
        mid.animate(
            frames.map((e) => ({
                transform: `translateX(${e.l - end.l}px) scaleX(${(e.r - e.l - CAP) / (tabW - CAP)})`,
            })),
            opts,
        )
    }, [index, n])

    // Resting geometry, in CSS so it tracks the dock's width with no JS
    const tabW = `((100% - ${2 * DOCK_PAD + (n - 1) * DOCK_GAP}px) / ${n})`
    const tabX = `(${DOCK_PAD}px + ${index} * (${tabW} + ${DOCK_GAP}px))`
    const pieceSx = {
        position: 'absolute',
        top: DOCK_PAD,
        bottom: DOCK_PAD,
        backgroundColor: colors.secondaryYellow,
        // Own layers up front, so a slide's first frame doesn't wait on promotion
        willChange: 'transform',
    } as const

    return (
        <Box component="nav" ref={navRef} sx={dockShellSx}>
            {/* The pill: caps + middle. Positions are inline, not sx — an sx
                value per index makes emotion inject a class on the first tap
                to each tab, a whole-document style recalc on the slide's
                first frames */}
            <Box
                aria-hidden
                ref={leftRef}
                style={{ left: `calc(${tabX})` }}
                sx={{ ...pieceSx, width: CAP, borderRadius: `${RADIUS}px` }}
            />
            <Box
                aria-hidden
                ref={midRef}
                style={{ left: `calc(${tabX} + ${RADIUS}px)` }}
                sx={{ ...pieceSx, width: `calc(${tabW} - ${CAP}px)`, transformOrigin: 'left center' }}
            />
            <Box
                aria-hidden
                ref={rightRef}
                style={{ left: `calc(${tabX} + ${tabW} - ${CAP}px)` }}
                sx={{ ...pieceSx, width: CAP, borderRadius: `${RADIUS}px` }}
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
