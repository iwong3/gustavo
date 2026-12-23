'use client'

/**
 * SwipeBack — swipe right anywhere on a page to do what the header's ← does.
 * Mounted by that arrow, so it's there exactly when the arrow is. The page
 * stays put; an arrow chip slides in from the left edge and turns yellow once
 * letting go would take you back.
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
import { IconArrowLeft } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { colors, hardShadow } from '@/lib/colors'
import { sidewaysScroller } from 'utils/sideways-scroller'

/** The system's own back swipe starts within this of the left edge. */
const SYSTEM_EDGE_PX = 24
/** Further than the 5px others lock at: back is the last to decide. */
const LOCK_PX = 10
/** Sideways has to clearly beat vertical, or a sloppy scroll goes back. */
const AXIS_RATIO = 1.5
const REST_MS = 250
/** Let go past this and you go back… */
const COMMIT_PX = 90
/** …or flick it: this fast (px/ms) and at least this far. */
const FLICK_SPEED = 0.5
const FLICK_MIN_PX = 40
/** After going back, ignore touches while the page changes. */
const COOLDOWN_MS = 500

const CHIP = 44
const CHIP_INSET = 12
/** How far off screen it waits: its shadow has to be out of sight too. */
const CHIP_HIDE = CHIP + 4

/** Something under the finger takes sideways drags without the browser's help. */
function handlesOwnTouch(from: Element, stop: Element) {
    for (let el: Element | null = from; el && el !== stop; el = el.parentElement) {
        const action = getComputedStyle(el).touchAction
        if (action === 'none' || action === 'pan-x') return true
    }
    return false
}

export function SwipeBack({ onBack }: { onBack: () => void }) {
    const chipRef = useRef<HTMLDivElement>(null)
    const onBackRef = useRef(onBack)
    useEffect(() => {
        onBackRef.current = onBack
    })

    useEffect(() => {
        const area = document.getElementById('main-scroll')
        const chip = chipRef.current
        if (!area || !chip) return

        let startX = 0
        let startY = 0
        let startT = 0
        let phase: 'off' | 'undecided' | 'locked' | 'owned' = 'off'
        let dx = 0
        let lastX = 0
        let lastT = 0
        let velocity = 0
        let armed = false
        let wentAt = -Infinity

        const draw = () => {
            const p = Math.min(1, Math.max(0, dx / COMMIT_PX))
            chip.style.transition = 'background-color 120ms'
            chip.style.transform = `translate3d(${p * (CHIP_HIDE + CHIP_INSET)}px, 0, 0)`
            const now = dx >= COMMIT_PX
            if (now !== armed) {
                armed = now
                chip.style.backgroundColor = armed ? colors.primaryYellow : colors.primaryWhite
                if (armed) navigator.vibrate?.(8)
            }
        }
        const stop = () => {
            phase = 'off'
            armed = false
            chip.style.transition = 'transform 180ms ease-out, background-color 120ms'
            chip.style.transform = ''
            chip.style.backgroundColor = colors.primaryWhite
        }

        const onStart = (e: TouchEvent) => {
            // A second finger ends it: that's a pinch
            if (phase !== 'off') stop()
            const target = e.target
            const t = e.touches[0]
            if (
                e.touches.length !== 1 ||
                e.defaultPrevented ||
                !(target instanceof Element) ||
                !area.contains(target) ||
                t.clientX < SYSTEM_EDGE_PX ||
                e.timeStamp - wentAt < COOLDOWN_MS ||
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
            if (phase === 'off') return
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
                // Measure from here, so the chip doesn't jump by the lock distance
                startX = lastX = t.clientX
                lastT = e.timeStamp
                velocity = 0
                const box = area.getBoundingClientRect()
                const top = Math.min(box.bottom - CHIP - 8, Math.max(box.top + 8, startY - CHIP / 2))
                chip.style.top = `${top}px`
            }
            if (e.cancelable) e.preventDefault()
            dx = t.clientX - startX
            if (e.timeStamp > lastT) {
                velocity = (t.clientX - lastX) / (e.timeStamp - lastT)
                lastX = t.clientX
                lastT = e.timeStamp
            }
            draw()
        }

        const onEnd = (e: TouchEvent) => {
            if (phase !== 'owned') {
                phase = 'off'
                return
            }
            const go = dx >= COMMIT_PX || (dx > FLICK_MIN_PX && velocity > FLICK_SPEED)
            stop()
            if (!go) return
            wentAt = e.timeStamp
            onBackRef.current()
        }
        // The system took the touch over (its own back swipe, a call): not ours
        const onCancel = () => {
            if (phase !== 'off') stop()
        }

        // Tells SidePager that a right swipe on its first side has a use
        area.dataset.swipeBack = ''
        document.addEventListener('touchstart', onStart, { passive: true })
        document.addEventListener('touchmove', onMove, { passive: false })
        document.addEventListener('touchend', onEnd, { passive: true })
        document.addEventListener('touchcancel', onCancel, { passive: true })
        return () => {
            delete area.dataset.swipeBack
            document.removeEventListener('touchstart', onStart)
            document.removeEventListener('touchmove', onMove)
            document.removeEventListener('touchend', onEnd)
            document.removeEventListener('touchcancel', onCancel)
        }
    }, [])

    return createPortal(
        <Box
            ref={chipRef}
            aria-hidden
            sx={{
                position: 'fixed',
                top: 0,
                left: -CHIP_HIDE,
                width: CHIP,
                height: CHIP,
                zIndex: 20,
                boxSizing: 'border-box',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                color: colors.primaryBlack,
                backgroundColor: colors.primaryWhite,
                borderRadius: '4px',
                ...hardShadow,
            }}>
            <IconArrowLeft size={22} stroke={2} />
        </Box>,
        document.body
    )
}
