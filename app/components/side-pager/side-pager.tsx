'use client'

/**
 * SidePager — a page's two sides next to each other (Home: Trips | Health;
 * the Trips page: Trips | Ongoing); swipe sideways to move between them. The
 * header's switch (SideRail) shows where you are and switches on tap. Which
 * side is showing lives in the page's store (side-pager-store).
 *
 * At rest only the current side is laid out; the other is absolute, hidden
 * and zero-height, so it never stretches the scroll area (or Home's greeting
 * fit check). A swipe reveals it beside the current side, level with the top
 * of the screen (wherever you'd scrolled to), and on commit the two swap
 * roles and the scroll position shifts to match, so nothing jumps.
 *
 * The swipe works anywhere on the page, not just on the sides' content: a
 * short or empty side would leave only a sliver to swipe on. So the gesture
 * listens on the page's scroller.
 *
 * Gestures follow the code guide's Touch Gesture Conventions: axis-lock,
 * `touch-action: pan-y`, preventDefault once owned, and yield to anything
 * inside that claimed the drag first — supplement rows (Undo), the Latest
 * deck, the passport's page turns, a lifted row being reordered. A sideways
 * scroller (the routine chips) scrolls first while it still can. Drag
 * positions are written straight to the DOM — no React render per frame.
 */
import { Box } from '@mui/material'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { sidewaysScroller } from 'utils/sideways-scroller'

import type { SidePagerStore } from './side-pager-store'

export const SETTLE_MS = 280
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** Travel before deciding whether a drag is sideways (house convention). */
const LOCK_PX = 5
/** Let go past this share of the width and the side changes… */
const COMMIT_SHARE = 0.3
/** …or flick it: this fast (px/ms) and at least this far. */
const FLICK_SPEED = 0.35
const FLICK_MIN_PX = 24
/** Drag past the last side: the page follows at this rate (rubber band). */
const EDGE_RESIST = 0.15

export default function SidePager<S extends string>({
    store,
    sides,
    pages,
    padX,
    topGap,
    gap = 2,
}: {
    store: SidePagerStore<S>
    /** The two sides, left then right. Before the store decides, the left one shows. */
    sides: readonly [S, S]
    pages: readonly [ReactNode, ReactNode]
    /** The page's horizontal padding: the sides break out of it to slide
     *  edge to edge, and pad their own content back in. */
    padX: number
    /** The page's top padding (px): a revealed side sits this far below the
     *  screen's top edge, where the page's own top sits at scroll 0. */
    topGap: number
    /** Space between each side's children (theme units). */
    gap?: number
}) {
    const side = store((st) => st.side) ?? sides[0]
    const target: 0 | 1 = side === sides[1] ? 1 : 0
    // The side in the flow; the other is out of it (hidden at rest)
    const [shown, setShown] = useState<0 | 1>(target)

    const wrapRef = useRef<HTMLDivElement>(null)
    const leftRef = useRef<HTMLDivElement>(null)
    const rightRef = useRef<HTMLDivElement>(null)
    const shownRef = useRef(shown)
    // How far down the revealed side is drawn (to meet the screen's top)
    const yOffRef = useRef(0)
    const movingRef = useRef(false)
    const timerRef = useRef<number | null>(null)
    // On screen yet? A side set before then (from the URL) shows without a slide
    const paintedRef = useRef(false)
    useEffect(() => {
        const frame = requestAnimationFrame(() => {
            paintedRef.current = true
        })
        return () => cancelAnimationFrame(frame)
    }, [])
    const controlRef = useRef<{ settle: (to: 0 | 1) => void; rest: () => void } | null>(null)
    const sidesRef = useRef(sides)
    useEffect(() => {
        sidesRef.current = sides
    })

    // Imperative controls + the touch gesture, set up once
    useEffect(() => {
        const wrap = wrapRef.current
        const leftEl = leftRef.current
        const rightEl = rightRef.current
        if (!wrap || !leftEl || !rightEl) return
        const els = [leftEl, rightEl]
        const scroller = document.getElementById('main-scroll')
        const area = scroller ?? wrap
        const state = store.getState
        const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        const width = () => wrap.clientWidth || 1

        /** Draw the shown side `dx` px off its spot, the other side beside it. */
        const place = (dx: number, animate: boolean) => {
            const a = shownRef.current
            const other = els[1 - a]
            // The other side waits right of the left side, left of the right
            const dir = a === 0 ? 1 : -1
            const transition = animate ? `transform ${SETTLE_MS}ms ${EASE}` : 'none'
            els[a].style.transition = transition
            els[a].style.transform = `translate3d(${dx}px, 0, 0)`
            other.style.transition = transition
            other.style.transform = `translate3d(calc(${dir * 100}% + ${dx}px), ${yOffRef.current}px, 0)`
            state().setProgress(Math.min(1, Math.max(0, a - dx / width())), !animate)
        }

        /** Show the other side beside the current one, level with the screen's top. */
        const reveal = () => {
            if (movingRef.current) return
            movingRef.current = true
            const screenTop = (scroller?.getBoundingClientRect().top ?? 0) + topGap
            yOffRef.current = Math.max(0, screenTop - wrap.getBoundingClientRect().top)
            const other = els[1 - shownRef.current]
            other.style.visibility = 'visible'
            other.style.height = 'auto'
            other.style.overflow = 'visible'
        }

        /** Back to rest: drop every inline style (the sx positions take over). */
        const rest = () => {
            movingRef.current = false
            for (const el of els) {
                el.style.transition = ''
                el.style.transform = ''
                el.style.visibility = ''
                el.style.height = ''
                el.style.overflow = ''
            }
            state().setProgress(shownRef.current, false)
        }

        /** Slide to side `to` from wherever the sides are now. */
        const settle = (to: 0 | 1) => {
            if (timerRef.current !== null) window.clearTimeout(timerRef.current)
            const a = shownRef.current
            const ms = reduceMotion() || !paintedRef.current ? 0 : SETTLE_MS
            if (to === a) {
                if (!movingRef.current) return
                place(0, ms > 0)
                timerRef.current = window.setTimeout(() => {
                    timerRef.current = null
                    yOffRef.current = 0
                    rest()
                }, ms)
                return
            }
            if (!movingRef.current) {
                // A tap on the rail: start from rest, painted before the slide
                reveal()
                place(0, false)
                void wrap.offsetWidth
            }
            place(a === 0 ? -width() : width(), ms > 0)
            // The swap (setShown → layout effect) lands the new side in the flow
            timerRef.current = window.setTimeout(() => {
                timerRef.current = null
                setShown(to)
            }, ms)
        }
        controlRef.current = { settle, rest }
        // The side can change with no pager here (the rail tapped while the page
        // loads, or over Watch's filters): tell the rail where this one starts
        state().setProgress(shownRef.current, false)

        // ── Touch ───────────────────────────────────────────────────────────
        let startX = 0
        let startY = 0
        let axis: 'x' | 'y' | null = null
        let owned = false
        let yielded = false
        let dx = 0
        let lastX = 0
        let lastT = 0
        let velocity = 0
        let sideways: HTMLElement | null = null

        const onStart = (e: TouchEvent) => {
            axis = null
            owned = false
            // A drag in the field being typed in moves its cursor
            const typing =
                e.target === document.activeElement &&
                (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
            yielded = e.touches.length !== 1 || typing
            if (yielded) return
            const t = e.touches[0]
            startX = lastX = t.clientX
            startY = t.clientY
            lastT = e.timeStamp
            velocity = 0
            dx = 0
            sideways = sidewaysScroller(e.target, area)
        }

        const onMove = (e: TouchEvent) => {
            if (yielded) return
            // Something inside claimed this drag first (rule 4)
            if (e.defaultPrevented && !owned) {
                yielded = true
                return
            }
            const t = e.touches[0]
            const mx = t.clientX - startX
            const my = t.clientY - startY
            if (axis === null) {
                if (Math.abs(mx) < LOCK_PX && Math.abs(my) < LOCK_PX) return
                axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
                if (axis === 'y') yielded = true
                // Decide ownership on the next move, so inner handlers (which
                // also lock on this one) get to claim it first
                return
            }
            if (!owned) {
                const canScroll =
                    sideways &&
                    (mx < 0
                        ? sideways.scrollLeft + sideways.clientWidth < sideways.scrollWidth - 1
                        : sideways.scrollLeft > 0)
                // A settling slide finishes, and nothing else gets the drag:
                // two quick swipes to the left side shouldn't also go back
                if (timerRef.current !== null) {
                    if (e.cancelable) e.preventDefault()
                    yielded = true
                    return
                }
                // A sideways scroller scrolls first; a right swipe on the left
                // side is SwipeBack's, on pages that have a ←
                const goesBack = mx > 0 && shownRef.current === 0 && area.dataset.swipeBack !== undefined
                if (canScroll || goesBack) {
                    yielded = true
                    return
                }
                owned = true
                reveal()
                // Measure from here, so the side doesn't jump by the lock distance
                startX = lastX = t.clientX
                lastT = e.timeStamp
            }
            if (e.cancelable) e.preventDefault()

            const a = shownRef.current
            let d = t.clientX - startX
            const towardOther = a === 0 ? d < 0 : d > 0
            if (!towardOther) d *= EDGE_RESIST
            dx = d
            if (e.timeStamp > lastT) {
                velocity = (t.clientX - lastX) / (e.timeStamp - lastT)
                lastX = t.clientX
                lastT = e.timeStamp
            }
            place(d, false)
        }

        const onEnd = () => {
            if (!owned) return
            owned = false
            const a = shownRef.current
            const towardOther = a === 0 ? dx < 0 : dx > 0
            const flick =
                Math.abs(dx) > FLICK_MIN_PX &&
                Math.abs(velocity) > FLICK_SPEED &&
                (a === 0 ? velocity < 0 : velocity > 0)
            if (towardOther && (Math.abs(dx) > width() * COMMIT_SHARE || flick)) {
                navigator.vibrate?.(8)
                // The side change slides it the rest of the way (effect below)
                state().setSide(sidesRef.current[1 - a])
            } else {
                settle(a)
            }
        }

        const touchAction = area.style.touchAction
        area.style.touchAction = 'pan-y'
        area.addEventListener('touchstart', onStart, { passive: true })
        area.addEventListener('touchmove', onMove, { passive: false })
        area.addEventListener('touchend', onEnd, { passive: true })
        area.addEventListener('touchcancel', onEnd, { passive: true })
        return () => {
            area.style.touchAction = touchAction
            area.removeEventListener('touchstart', onStart)
            area.removeEventListener('touchmove', onMove)
            area.removeEventListener('touchend', onEnd)
            area.removeEventListener('touchcancel', onEnd)
            if (timerRef.current !== null) window.clearTimeout(timerRef.current)
            controlRef.current = null
        }
    }, [store, topGap])

    // The side changed (rail tap, or a committed swipe): slide there
    useEffect(() => {
        controlRef.current?.settle(target)
    }, [target])

    // Swapped: the new side is in the flow now. Before paint, clear the drag
    // styles and shift the scroll so it stays where it was drawn.
    useLayoutEffect(() => {
        shownRef.current = shown
        const yOff = yOffRef.current
        yOffRef.current = 0
        controlRef.current?.rest()
        const scroller = document.getElementById('main-scroll')
        if (scroller && yOff > 0) scroller.scrollTop -= yOff
    }, [shown])

    const sideSx = (i: 0 | 1) =>
        i === shown
            ? { position: 'relative' as const }
            : {
                  position: 'absolute' as const,
                  top: 0,
                  left: 0,
                  width: '100%',
                  visibility: 'hidden' as const,
                  height: 0,
                  overflow: 'hidden' as const,
                  transform: `translateX(${i === 0 ? -100 : 100}%)`,
              }

    return (
        <Box
            ref={wrapRef}
            sx={{
                position: 'relative',
                marginX: -padX,
                overflowX: 'clip',
                touchAction: 'pan-y',
            }}>
            {pages.map((content, i) => (
                <Box
                    key={sides[i]}
                    ref={i === 0 ? leftRef : rightRef}
                    inert={i !== shown}
                    sx={{
                        ...sideSx(i as 0 | 1),
                        display: 'flex',
                        flexDirection: 'column',
                        gap,
                        paddingX: padX,
                    }}>
                    {content}
                </Box>
            ))}
        </Box>
    )
}
