'use client'

/**
 * HomePager — Home's two pages side by side, Trips on the left and Health on
 * the right (the tab bar's order); swipe sideways to move between them. The
 * header's rail (HomeSideRail) shows where you are and switches on tap. Which
 * page is showing lives in useHomePagerStore.
 *
 * At rest only the current page is laid out; the other is absolute, hidden
 * and zero-height, so it never stretches the scroll area or the home
 * greeting's fit check (HomeLayout). A swipe reveals it beside the current
 * page, level with the top of the screen (wherever you'd scrolled to), and on
 * commit the two swap roles and the scroll position shifts to match, so
 * nothing jumps.
 *
 * Gestures follow the code guide's Touch Gesture Conventions: axis-lock,
 * `touch-action: pan-y`, preventDefault once owned, and yield to anything
 * inside that claimed the drag first — supplement rows (Undo), the Latest
 * deck, a lifted row being reordered. A sideways scroller (the routine chips)
 * scrolls first while it still can. Drag positions are written straight to
 * the DOM — no React render per frame.
 */
import { Box } from '@mui/material'
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { type HomeSide, SIDE_INDEX, useHomePagerStore } from './home-pager-store'

const SIDES: HomeSide[] = ['trips', 'health']
const SETTLE_MS = 280
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'
/** Travel before deciding whether a drag is sideways (house convention). */
const LOCK_PX = 5
/** Let go past this share of the width and the page moves… */
const COMMIT_SHARE = 0.3
/** …or flick it: this fast (px/ms) and at least this far. */
const FLICK_SPEED = 0.35
const FLICK_MIN_PX = 24
/** Drag past the last page: the page follows at this rate (rubber band). */
const EDGE_RESIST = 0.15
/** HomeLayout's horizontal padding: pages break out of it to slide edge to
 *  edge, and pad their own content back in. */
const PAGE_PAD_X = 4
/** A revealed page sits this far below the screen's top edge (HomeLayout's
 *  top padding), where the page's own top sits at scroll 0. */
const TOP_GAP = 8

/** The nearest sideways-scrollable element from `from` up to `stop`. */
function sidewaysScroller(from: EventTarget | null, stop: Element): HTMLElement | null {
    for (let el = from instanceof Element ? from : null; el && el !== stop; el = el.parentElement) {
        if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1) {
            const overflowX = getComputedStyle(el).overflowX
            if (overflowX === 'auto' || overflowX === 'scroll') return el
        }
    }
    return null
}

export default function HomePager({ trips, health }: { trips: ReactNode; health: ReactNode }) {
    const side = useHomePagerStore((st) => st.side) ?? 'trips'
    const setSide = useHomePagerStore((st) => st.setSide)
    const target = SIDE_INDEX[side]
    // The page in the flow; the other is out of it (hidden at rest)
    const [shown, setShown] = useState<0 | 1>(target)

    const wrapRef = useRef<HTMLDivElement>(null)
    const tripsRef = useRef<HTMLDivElement>(null)
    const healthRef = useRef<HTMLDivElement>(null)
    const shownRef = useRef(shown)
    // How far down the revealed page is drawn (to meet the screen's top)
    const yOffRef = useRef(0)
    const movingRef = useRef(false)
    const timerRef = useRef<number | null>(null)
    const controlRef = useRef<{ settle: (to: 0 | 1) => void; rest: () => void } | null>(null)

    // Imperative controls + the touch gesture, set up once
    useEffect(() => {
        const wrap = wrapRef.current
        const tripsEl = tripsRef.current
        const healthEl = healthRef.current
        if (!wrap || !tripsEl || !healthEl) return
        const pages = [tripsEl, healthEl]
        const scroller = document.getElementById('main-scroll')
        const store = useHomePagerStore.getState
        const reduceMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        const width = () => wrap.clientWidth || 1

        /** Draw the shown page `dx` px off its spot, the other page beside it. */
        const place = (dx: number, animate: boolean) => {
            const a = shownRef.current
            const other = pages[1 - a]
            // The other page waits right of Trips, left of Health
            const dir = a === 0 ? 1 : -1
            const transition = animate ? `transform ${SETTLE_MS}ms ${EASE}` : 'none'
            pages[a].style.transition = transition
            pages[a].style.transform = `translate3d(${dx}px, 0, 0)`
            other.style.transition = transition
            other.style.transform = `translate3d(calc(${dir * 100}% + ${dx}px), ${yOffRef.current}px, 0)`
            store().setProgress(Math.min(1, Math.max(0, a - dx / width())), !animate)
        }

        /** Show the other page beside the current one, level with the screen's top. */
        const reveal = () => {
            if (movingRef.current) return
            movingRef.current = true
            const screenTop = (scroller?.getBoundingClientRect().top ?? 0) + TOP_GAP
            yOffRef.current = Math.max(0, screenTop - wrap.getBoundingClientRect().top)
            const other = pages[1 - shownRef.current]
            other.style.visibility = 'visible'
            other.style.height = 'auto'
            other.style.overflow = 'visible'
        }

        /** Back to rest: drop every inline style (the sx positions take over). */
        const rest = () => {
            movingRef.current = false
            for (const el of pages) {
                el.style.transition = ''
                el.style.transform = ''
                el.style.visibility = ''
                el.style.height = ''
                el.style.overflow = ''
            }
            store().setProgress(shownRef.current, false)
        }

        /** Slide to page `to` from wherever the pages are now. */
        const settle = (to: 0 | 1) => {
            if (timerRef.current !== null) window.clearTimeout(timerRef.current)
            const a = shownRef.current
            const ms = reduceMotion() ? 0 : SETTLE_MS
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
            // The swap (setShown → layout effect) lands the new page in the flow
            timerRef.current = window.setTimeout(() => {
                timerRef.current = null
                setShown(to)
            }, ms)
        }
        controlRef.current = { settle, rest }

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
            yielded = e.touches.length !== 1
            if (yielded) return
            const t = e.touches[0]
            startX = lastX = t.clientX
            startY = t.clientY
            lastT = e.timeStamp
            velocity = 0
            dx = 0
            sideways = sidewaysScroller(e.target, wrap)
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
                // A sideways scroller scrolls first; a settling slide finishes
                if (canScroll || timerRef.current !== null) {
                    yielded = true
                    return
                }
                owned = true
                reveal()
                // Measure from here, so the page doesn't jump by the lock distance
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
                setSide(SIDES[1 - a])
            } else {
                settle(a)
            }
        }

        wrap.addEventListener('touchstart', onStart, { passive: true })
        wrap.addEventListener('touchmove', onMove, { passive: false })
        wrap.addEventListener('touchend', onEnd, { passive: true })
        wrap.addEventListener('touchcancel', onEnd, { passive: true })
        return () => {
            wrap.removeEventListener('touchstart', onStart)
            wrap.removeEventListener('touchmove', onMove)
            wrap.removeEventListener('touchend', onEnd)
            wrap.removeEventListener('touchcancel', onEnd)
            if (timerRef.current !== null) window.clearTimeout(timerRef.current)
            controlRef.current = null
        }
    }, [setSide])

    // The side changed (rail tap, or a committed swipe): slide there
    useEffect(() => {
        controlRef.current?.settle(target)
    }, [target])

    // Swapped: the new page is in the flow now. Before paint, clear the drag
    // styles and shift the scroll so it stays where it was drawn.
    useLayoutEffect(() => {
        shownRef.current = shown
        const yOff = yOffRef.current
        yOffRef.current = 0
        controlRef.current?.rest()
        const scroller = document.getElementById('main-scroll')
        if (scroller && yOff > 0) scroller.scrollTop -= yOff
    }, [shown])

    const pageSx = (i: 0 | 1) =>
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
                marginX: -PAGE_PAD_X,
                overflowX: 'clip',
                touchAction: 'pan-y',
            }}>
            {([trips, health] as const).map((content, i) => (
                <Box
                    key={SIDES[i]}
                    ref={i === 0 ? tripsRef : healthRef}
                    inert={i !== shown}
                    sx={{
                        ...pageSx(i as 0 | 1),
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        paddingX: PAGE_PAD_X,
                    }}>
                    {content}
                </Box>
            ))}
        </Box>
    )
}
