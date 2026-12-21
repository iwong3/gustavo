'use client'

/**
 * usePanZoom — pinch/drag/wheel/double-tap pan & zoom for a canvas element
 * (the trip map's <svg>), matching how native map apps behave:
 *
 * - Pinch is direct manipulation: zoom follows the finger-distance ratio 1:1,
 *   anchored at the fingers' midpoint, and moving the midpoint pans — the map
 *   stays glued under the fingers.
 * - Drag pans; double-tap (or double-click) zooms in 2× at that point, animated.
 * - Wheel / trackpad scroll zoom at the pointer (d3-zoom's curve); trackpad
 *   pinch arrives as ctrl+wheel (Chrome/Firefox) or gesture events (Safari)
 *   and goes through the pinch path.
 * - Edges and zoom limits clamp rather than reject, so an overshooting gesture
 *   still moves as far as it can.
 *
 * Why not @visx/zoom (used before): its scale() composes each step onto a ref
 * that's only refreshed inside a React state updater. Two touch events between
 * renders — always the case with pointer events, which fire once per finger per
 * frame — so the second step builds on a stale matrix and overwrites the first.
 * About half of every pinch was silently dropped, which read as "the zoom isn't
 * sensitive enough". Here the view lives in a ref we update synchronously, and
 * React state is just its render copy.
 */

import { useGesture } from '@use-gesture/react'
import { useCallback, useEffect, useRef, useState } from 'react'

import {
    clampView,
    interpolateView,
    panBy,
    pinchStep,
    zoomAt,
    type PanZoomBounds,
    type PanZoomView,
} from '@/lib/pan-zoom'

const DOUBLE_TAP_MS = 300
const DOUBLE_TAP_SLOP_PX = 30
const DOUBLE_TAP_ZOOM = 2
const ANIMATION_MS = 250

// Wheel: d3-zoom's formula — scale ∝ 2^(−deltaY·k), k per deltaMode
// (pixels/lines/pages). A trackpad's tiny deltas become tiny zoom steps; a
// mouse notch (±100px) is ≈ ×1.15. Clamped so a jumpy high-res wheel can't leap.
const wheelFactor = (e: WheelEvent) => {
    const k = e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002
    return Math.min(1.25, Math.max(0.8, Math.pow(2, -e.deltaY * k)))
}

type PinchMemo = { scale: number; origin: [number, number]; left: number; top: number }

export function usePanZoom<T extends HTMLElement | SVGElement>({
    width,
    height,
    minK,
    maxK,
    initial,
}: {
    width: number
    height: number
    minK: number
    maxK: number
    /** Opening view; also where reset() returns to. */
    initial: PanZoomView
}) {
    const bounds: PanZoomBounds = { width, height, minK, maxK }
    const targetRef = useRef<T>(null)
    const [view, setView] = useState<PanZoomView>(() => clampView(initial, bounds))
    // Source of truth for gestures — React state lags behind by up to a frame.
    const viewRef = useRef(view)
    const [dragging, setDragging] = useState(false)
    const frameRef = useRef(0)
    const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null)

    const commit = useCallback((v: PanZoomView) => {
        viewRef.current = v
        setView(v)
    }, [])

    const stopAnimation = useCallback(() => {
        cancelAnimationFrame(frameRef.current)
        frameRef.current = 0
    }, [])

    const animateTo = useCallback(
        (target: PanZoomView) => {
            stopAnimation()
            if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
                commit(target)
                return
            }
            const from = viewRef.current
            const start = performance.now()
            const step = (now: number) => {
                const p = Math.min(1, (now - start) / ANIMATION_MS)
                const eased = 1 - Math.pow(1 - p, 3) // ease-out cubic
                commit(p < 1 ? interpolateView(from, target, eased) : target)
                frameRef.current = p < 1 ? requestAnimationFrame(step) : 0
            }
            frameRef.current = requestAnimationFrame(step)
        },
        [commit, stopAnimation]
    )

    useEffect(() => stopAnimation, [stopAnimation])

    const toLocal = (clientX: number, clientY: number): [number, number] => {
        const r = targetRef.current?.getBoundingClientRect()
        return r ? [clientX - r.left, clientY - r.top] : [clientX, clientY]
    }

    useGesture(
        {
            onDrag: ({ first, active, pinching, tap, delta: [dx, dy], xy: [cx, cy] }) => {
                if (first) stopAnimation()
                setDragging(active && !pinching && !tap)
                if (tap) {
                    const now = Date.now()
                    const prev = lastTapRef.current
                    if (prev && now - prev.t < DOUBLE_TAP_MS && Math.hypot(cx - prev.x, cy - prev.y) < DOUBLE_TAP_SLOP_PX) {
                        lastTapRef.current = null
                        animateTo(zoomAt(viewRef.current, DOUBLE_TAP_ZOOM, toLocal(cx, cy), bounds))
                    } else {
                        lastTapRef.current = { t: now, x: cx, y: cy }
                    }
                    return
                }
                // The pinch handler owns two-finger movement. delta is per-event,
                // so a finger left down after a pinch resumes panning without a jump.
                if (pinching) return
                if (dx || dy) commit(panBy(viewRef.current, dx, dy, bounds))
            },
            // movement[0] is the finger-distance ratio since the pinch began
            // (gesture scale / wheel-accumulated scale on trackpads); each event
            // applies just the change since the previous one, to the live view.
            onPinch: ({ first, movement: [scale], origin: [ox, oy], memo }): PinchMemo | undefined => {
                if (first || !memo) {
                    stopAnimation()
                    const r = targetRef.current?.getBoundingClientRect()
                    const left = r?.left ?? 0
                    const top = r?.top ?? 0
                    return { scale, origin: [ox - left, oy - top], left, top }
                }
                const prev = memo as PinchMemo
                const origin: [number, number] = [ox - prev.left, oy - prev.top]
                if (scale > 0 && prev.scale > 0) {
                    commit(pinchStep(viewRef.current, scale / prev.scale, prev.origin, origin, bounds))
                }
                return { ...prev, scale, origin }
            },
            onWheel: ({ event, active, pinching }) => {
                // ctrl+wheel is a trackpad pinch — the pinch handler takes it.
                // The trailing inactive call re-sends the last event; skip it.
                if (!active || pinching || event.ctrlKey) return
                event.preventDefault()
                stopAnimation()
                commit(zoomAt(viewRef.current, wheelFactor(event), toLocal(event.clientX, event.clientY), bounds))
            },
        },
        {
            target: targetRef,
            eventOptions: { passive: false },
            drag: { filterTaps: true },
        }
    )

    const reset = () => animateTo(clampView(initial, bounds))

    return { ref: targetRef, view, dragging, reset }
}
