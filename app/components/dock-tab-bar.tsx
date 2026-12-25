'use client'

import { Box, Typography } from '@mui/material'
import Link from 'next/link'
import { useLayoutEffect, useRef, useState } from 'react'

import { DOCK_GAP, DOCK_PAD, DOCK_RADIUS, dockItemSx, dockShellSx } from '@/lib/bottom-dock'
import { colors, pressIconSx, watchColors } from '@/lib/colors'
import { signDockSx, signLitTabSx, signPillSx } from 'components/watch/sign-line'

export type DockTab = {
    label: string
    href: string
    icon: React.ComponentType<{ size?: number; stroke?: number }>
}

// Apple-style spring (the same shape as Motion's { visualDuration: 0.4,
// bounce: 0.2 }): it reads as arrived after ~400ms, then settles with a hint
// of overshoot. Same time for every jump, however far. A 240ms eased slide
// moved so far per screen redraw on long jumps that the pill seemed to land
// on each tab it crossed.
const VISUAL_S = 0.4
const BOUNCE = 0.2
const OMEGA = (2 * Math.PI) / (VISUAL_S * 1.2) // natural frequency, rad/s
const ZETA = 1 - BOUNCE // damping ratio (<1: a little overshoot)
const OMEGA_D = OMEGA * Math.sqrt(1 - ZETA * ZETA)
// Run until it's within ~0.3px of a 4-tab jump; keyframes every ~16ms
const SPRING_MS = 650
const STEPS = 40

/**
 * Position and velocity (px, px/s) of a damped spring heading to 0, from
 * offset x0 moving at v0. Closed form, so an interrupted slide can hand its
 * exact position AND momentum to the next one.
 */
function spring(x0: number, v0: number) {
    const a = x0
    const b = (v0 + ZETA * OMEGA * x0) / OMEGA_D
    return (tMs: number) => {
        const t = tMs / 1000
        const decay = Math.exp(-ZETA * OMEGA * t)
        const cos = Math.cos(OMEGA_D * t)
        const sin = Math.sin(OMEGA_D * t)
        return {
            x: decay * (a * cos + b * sin),
            v: decay * ((OMEGA_D * b - ZETA * OMEGA * a) * cos - (ZETA * OMEGA * b + OMEGA_D * a) * sin),
        }
    }
}

/**
 * The tab bar inside the bottom dock. The active marker is ONE cream pill
 * that slides between tabs on a spring.
 *
 * At rest the pill sits on the active tab by plain CSS. A move is a Web
 * Animation of `translateX` in plain pixels (compositor-friendly), from the
 * old spot to zero offset, with the spring precomputed into keyframes.
 *
 * It moves the moment a tab is tapped, not when the route has loaded: a tap
 * sets a pending target that wins until `activeHref` next changes (the
 * navigation landing, or a back swipe), which clears it.
 */
export function DockTabBar({
    tabs,
    activeHref,
    onTabClick,
    sign = false,
}: {
    tabs: DockTab[]
    activeHref: string
    /** Runs first; call preventDefault() to keep the tap (e.g. scroll-to-top). */
    onTabClick?: (e: React.MouseEvent, href: string) => void
    /** Dressed for Watch: a red theater sign, a lamp over the tab you're on. */
    sign?: boolean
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
    // The spring in flight, if any, so a tap mid-slide starts the next one
    // from where the pill really is, keeping its momentum
    const runRef = useRef<{
        endX: number
        at: ReturnType<typeof spring>
        anim: Animation
    } | null>(null)

    // Before paint: the pill has already jumped to the new tab (its CSS), so
    // the animation runs from the old spot back to zero offset
    useLayoutEffect(() => {
        const from = prevIndexRef.current
        prevIndexRef.current = index
        const nav = navRef.current
        const pill = pillRef.current
        if (from === index || !nav || !pill) return

        // Where the spring in flight (if any) has got to, read before cancelling
        const run = runRef.current
        const elapsed = run && run.anim.playState === 'running' ? Number(run.anim.currentTime) : NaN
        runRef.current = null
        pill.getAnimations().forEach((a) => a.cancel())
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

        const tabW = (nav.clientWidth - 2 * DOCK_PAD - (n - 1) * DOCK_GAP) / n
        const xOf = (i: number) => DOCK_PAD + i * (tabW + DOCK_GAP)
        const endX = xOf(index)
        let startX = xOf(from)
        let v0 = 0
        if (run && Number.isFinite(elapsed)) {
            const now = run.at(elapsed)
            startX = run.endX + now.x
            v0 = now.v
        }

        const at = spring(startX - endX, v0)
        const frames = Array.from({ length: STEPS + 1 }, (_, k) => ({
            transform: `translateX(${k === STEPS ? 0 : at((k / STEPS) * SPRING_MS).x}px)`,
        }))
        const anim = pill.animate(frames, { duration: SPRING_MS, easing: 'linear' })
        runRef.current = { endX, at, anim }
    }, [index, n])

    // Resting geometry, in CSS so it tracks the dock's width with no JS
    const tabW = `((100% - ${2 * DOCK_PAD + (n - 1) * DOCK_GAP}px) / ${n})`

    return (
        <Box component="nav" ref={navRef} sx={sign ? signDockSx : dockShellSx}>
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
                    borderRadius: DOCK_RADIUS,
                    backgroundColor: colors.secondaryYellow,
                    // Own layer up front, so the first frame doesn't wait on promotion
                    willChange: 'transform',
                    ...(sign && signPillSx),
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
                        sx={{ ...pressIconSx, ...dockItemSx(isActive), ...(sign && (isActive ? signLitTabSx : { color: watchColors.dockName })) }}>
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
