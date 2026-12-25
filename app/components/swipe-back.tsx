'use client'

/**
 * SwipeBack — swipe right anywhere on a page to do what the header's ← does.
 * Mounted by that arrow, so it's there exactly when the arrow is. The page
 * (header included; the dock stays) follows the finger and uncovers a stand-in
 * for the page behind it: plain outlines, not the real one, which takes over
 * once it has rendered.
 *
 * What slides is marked data-swipe-page in the app shell.
 *
 * It's the last gesture in line. It listens on the document, so everything on
 * the page has seen a move before it does, and it leaves alone:
 * - drags something claimed with preventDefault (rows, SidePager, …)
 * - anything inside a sideways scroller, even one already at its start
 * - elements that handle every touch themselves (touch-action: none — maps,
 *   drag handles, sliders)
 * - a finger that rested first (a long-press lift, selecting text)
 * - the screen's left edge, where iOS and Android have their own back swipe
 * - anything outside #main-scroll (drawers, dialogs, the games layer)
 * See .claude/docs/code-guide.md § Touch Gesture Conventions.
 */
import { Box } from '@mui/material'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { DOCK_SPACE } from '@/lib/bottom-dock'
import { colors } from '@/lib/colors'
import { columnPaddingX } from '@/lib/layout'
import { roomBackground } from 'components/watch/room'
import { isWatchPath } from 'components/watch/sign-line'
import { sidewaysScroller } from 'utils/sideways-scroller'

/** The system's own back swipe starts within this of the left edge. */
const SYSTEM_EDGE_PX = 24
/** Further than the 5px others lock at: back is the last to decide. */
const LOCK_PX = 10
/** Sideways has to clearly beat vertical, or a sloppy scroll goes back. */
const AXIS_RATIO = 1.5
const REST_MS = 250
/** Let go past this share of the screen (at most this far) and you go back… */
const COMMIT_SHARE = 0.35
const COMMIT_MAX_PX = 180
/** …or flick it: this fast (px/ms) and at least this far. */
const FLICK_SPEED = 0.5
const FLICK_MIN_PX = 40
/** The rest of the way, after letting go. */
const SLIDE_MS = 220
const SLIDE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** If going back changed nothing by then, the page comes back. */
const GIVE_UP_MS = 2500
/** The page behind trails the finger: it starts this far left, and dimmed. */
const BEHIND_SHIFT = 0.25
const BEHIND_DIM = 0.12

/** Something under the finger takes sideways drags without the browser's help. */
function handlesOwnTouch(from: Element, stop: Element) {
    for (let el: Element | null = from; el && el !== stop; el = el.parentElement) {
        const action = getComputedStyle(el).touchAction
        if (action === 'none' || action === 'pan-x') return true
    }
    return false
}

/** A card on the page behind, too faint to be read as content. */
const outlineSx = {
    boxSizing: 'border-box',
    borderRadius: '4px',
    border: `1px solid ${colors.primaryBlack}40`,
    backgroundColor: colors.primaryWhite,
} as const

export function SwipeBack({ pathname, onBack }: { pathname: string; onBack: () => void }) {
    const behindRef = useRef<HTMLDivElement>(null)
    const dimRef = useRef<HTMLDivElement>(null)
    /** Puts the page back in place at once. */
    const resetRef = useRef<() => void>(() => {})
    const onWatch = isWatchPath(pathname)
    const onWatchRef = useRef(onWatch)
    const onBackRef = useRef(onBack)
    useEffect(() => {
        onBackRef.current = onBack
        onWatchRef.current = onWatch
    })

    // The next page renders into the boxes that slid away: put them back in the
    // same commit, before it paints (and before Gus's flight home measures them)
    useLayoutEffect(() => () => resetRef.current(), [pathname])

    useEffect(() => {
        const area = document.getElementById('main-scroll')
        const behind = behindRef.current
        const dim = dimRef.current
        if (!area || !behind || !dim) return

        let startX = 0
        let startY = 0
        let startT = 0
        // settling: sliding home after a drag that didn't go far enough
        // leaving: sliding off, then waiting for the page before to render
        let phase: 'off' | 'undecided' | 'locked' | 'owned' | 'settling' | 'leaving' = 'off'
        let dx = 0
        let lastX = 0
        let lastT = 0
        let velocity = 0
        let width = 0
        let page: HTMLElement[] = []
        let timer = 0

        const draw = (x: number, ms = 0) => {
            const p = x / width
            const ease = (prop: string) => (ms ? `${prop} ${ms}ms ${SLIDE_EASE}` : 'none')
            for (const el of page) {
                el.style.transition = ease('transform')
                el.style.transform = `translate3d(${x}px, 0, 0)`
            }
            behind.style.transition = ease('transform')
            behind.style.transform = `translate3d(${(p - 1) * BEHIND_SHIFT * width}px, 0, 0)`
            dim.style.transition = ease('opacity')
            dim.style.opacity = String((1 - p) * BEHIND_DIM)
        }
        const lift = () => {
            width = window.innerWidth
            page = Array.from(document.querySelectorAll<HTMLElement>('[data-swipe-page]'))
            for (const el of page) {
                // Over the page behind, with a hard edge down its left side
                if (el === area) el.style.zIndex = '3'
                if (el.dataset.swipePage === 'edge') {
                    el.style.boxShadow = `-1px 0 0 ${colors.primaryBlack}`
                    // On Watch the walls are behind the page: it takes its piece along
                    if (onWatchRef.current) el.style.background = roomBackground(el.getBoundingClientRect().top)
                }
            }
            behind.style.visibility = 'visible'
        }
        const reset = () => {
            window.clearTimeout(timer)
            for (const el of page) {
                el.style.transition = ''
                el.style.transform = ''
                el.style.zIndex = ''
                el.style.boxShadow = ''
                el.style.background = ''
            }
            page = []
            behind.style.visibility = 'hidden'
            phase = 'off'
        }
        resetRef.current = reset

        const slideMs = () =>
            window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SLIDE_MS
        const settle = () => {
            const ms = slideMs()
            phase = 'settling'
            draw(0, ms)
            timer = window.setTimeout(reset, ms)
        }
        const leave = () => {
            const ms = slideMs()
            phase = 'leaving'
            // The edge line has to clear the screen too
            draw(width + 1, ms)
            timer = window.setTimeout(() => {
                timer = window.setTimeout(reset, GIVE_UP_MS)
                onBackRef.current()
            }, ms)
        }

        const onStart = (e: TouchEvent) => {
            if (phase === 'leaving') return
            // A second finger ends it: that's a pinch
            if (phase === 'owned') return settle()
            // Caught on its way home: finish that first
            if (phase === 'settling') reset()
            phase = 'off'
            const target = e.target
            const t = e.touches[0]
            if (
                e.touches.length !== 1 ||
                e.defaultPrevented ||
                !(target instanceof Element) ||
                !area.contains(target) ||
                t.clientX < SYSTEM_EDGE_PX ||
                // A drag in the field being typed in moves its cursor
                (target === document.activeElement && target.matches('input, textarea')) ||
                target.closest('input[type="range"], [contenteditable="true"]') ||
                sidewaysScroller(target, area) ||
                handlesOwnTouch(target, area)
            )
                return
            phase = 'undecided'
            startX = t.clientX
            startY = t.clientY
            startT = e.timeStamp
        }

        const onMove = (e: TouchEvent) => {
            if (phase !== 'undecided' && phase !== 'locked' && phase !== 'owned') return
            const t = e.touches[0]
            if (phase !== 'owned') {
                // Claimed inside, or the browser is already scrolling
                if (e.defaultPrevented || !e.cancelable) {
                    phase = 'off'
                    return
                }
                const mx = t.clientX - startX
                const my = Math.abs(t.clientY - startY)
                if (phase === 'undecided') {
                    if (Math.abs(mx) < LOCK_PX && my < LOCK_PX) return
                    // Then wait one move: SidePager claims one after its lock
                    const back = mx > my * AXIS_RATIO && e.timeStamp - startT < REST_MS
                    phase = back ? 'locked' : 'off'
                    return
                }
                phase = 'owned'
                // Measure from here, so the page doesn't jump by the lock distance
                startX = lastX = t.clientX
                lastT = e.timeStamp
                velocity = 0
                lift()
            }
            if (e.cancelable) e.preventDefault()
            dx = Math.max(0, t.clientX - startX)
            if (e.timeStamp > lastT) {
                velocity = (t.clientX - lastX) / (e.timeStamp - lastT)
                lastX = t.clientX
                lastT = e.timeStamp
            }
            draw(dx)
        }

        const onEnd = () => {
            if (phase === 'owned') {
                const far = dx >= Math.min(width * COMMIT_SHARE, COMMIT_MAX_PX)
                if (far || (dx > FLICK_MIN_PX && velocity > FLICK_SPEED)) leave()
                else settle()
            } else if (phase === 'undecided' || phase === 'locked') phase = 'off'
        }
        // The system took the touch over (its own back swipe, a call): not ours
        const onCancel = () => {
            if (phase === 'owned') settle()
            else if (phase === 'undecided' || phase === 'locked') phase = 'off'
        }

        // Tells SidePager that a right swipe on its first side has a use
        area.dataset.swipeBack = ''
        document.addEventListener('touchstart', onStart, { passive: true })
        document.addEventListener('touchmove', onMove, { passive: false })
        document.addEventListener('touchend', onEnd, { passive: true })
        document.addEventListener('touchcancel', onCancel, { passive: true })
        return () => {
            reset()
            delete area.dataset.swipeBack
            document.removeEventListener('touchstart', onStart)
            document.removeEventListener('touchmove', onMove)
            document.removeEventListener('touchend', onEnd)
            document.removeEventListener('touchcancel', onCancel)
        }
    }, [])

    return createPortal(
        <Box
            ref={behindRef}
            aria-hidden
            sx={{
                position: 'fixed',
                top: 0,
                bottom: DOCK_SPACE,
                left: 0,
                right: 0,
                // Over the shell's status-bar strip, under the lifted page
                zIndex: 2,
                visibility: 'hidden',
                boxSizing: 'border-box',
                overflow: 'hidden',
                paddingTop: 'env(safe-area-inset-top, 0px)',
                paddingX: columnPaddingX(16),
                backgroundColor: colors.secondaryYellow,
                ...(onWatch && { background: roomBackground(), '& > div > div': { opacity: 0.18 } }),
            }}>
            <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Box sx={{ ...outlineSx, width: 34, height: 34 }} />
                <Box sx={{ ...outlineSx, width: 130, height: 20 }} />
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 1 }}>
                {Array.from({ length: 12 }, (_, i) => (
                    <Box key={i} sx={{ ...outlineSx, flexShrink: 0, height: 88 }} />
                ))}
            </Box>
            <Box
                ref={dimRef}
                sx={{ position: 'absolute', inset: 0, backgroundColor: colors.primaryBlack, opacity: 0 }}
            />
        </Box>,
        document.body
    )
}
