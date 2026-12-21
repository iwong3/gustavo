import { describe, expect, it } from 'vitest'

import { clampView, interpolateView, panBy, pinchStep, zoomAt, zoomToSeparate, type PanZoomView } from '../lib/pan-zoom'

const B = { width: 400, height: 300, minK: 1, maxK: 8 }

/** Where world point w lands on screen under view v. */
const toScreen = (v: PanZoomView, w: [number, number]) => [w[0] * v.k + v.x, w[1] * v.k + v.y]

describe('pinchStep', () => {
    it('keeps the world point under the fingers glued to them while zooming and panning', () => {
        const v = { k: 2, x: -200, y: -150 }
        const from: [number, number] = [200, 150]
        const world: [number, number] = [(from[0] - v.x) / v.k, (from[1] - v.y) / v.k]
        const to: [number, number] = [230, 140]
        const next = pinchStep(v, 1.5, from, to, B)
        expect(next.k).toBeCloseTo(3)
        const [sx, sy] = toScreen(next, world)
        expect(sx).toBeCloseTo(to[0])
        expect(sy).toBeCloseTo(to[1])
    })

    it('composes 1:1 — many small steps equal the overall finger-distance ratio', () => {
        let v: PanZoomView = { k: 1, x: 0, y: 0 }
        const steps = [1.05, 1.1, 1.02, 1.2, 1.08] // per-event distance ratios
        for (const r of steps) v = pinchStep(v, r, [200, 150], [200, 150], B)
        expect(v.k).toBeCloseTo(steps.reduce((a, b) => a * b, 1))
    })

    it('clamps scale to the bounds instead of rejecting the step', () => {
        const v = { k: 7, x: -1200, y: -900 }
        expect(pinchStep(v, 2, [200, 150], [200, 150], B).k).toBe(8)
        expect(pinchStep({ k: 1.2, x: -40, y: -30 }, 0.5, [200, 150], [200, 150], B).k).toBe(1)
    })

    it('zooming out near an edge still zooms (clamps the pan) rather than freezing', () => {
        // Pinned to the top-left corner; zooming out at the far corner would
        // pull the world's left/top edge into view without clamping.
        const v = { k: 4, x: 0, y: 0 }
        const next = pinchStep(v, 0.8, [400, 300], [400, 300], B)
        expect(next.k).toBeCloseTo(3.2)
        expect(next.x).toBeLessThanOrEqual(0)
        expect(next.y).toBeLessThanOrEqual(0)
    })
})

describe('clampView / panBy', () => {
    it('keeps the world covering the viewport', () => {
        expect(clampView({ k: 2, x: 50, y: -1000 }, B)).toEqual({ k: 2, x: 0, y: -300 })
        expect(panBy({ k: 1, x: 0, y: 0 }, 30, 30, B)).toEqual({ k: 1, x: 0, y: 0 })
    })
})

describe('zoomAt', () => {
    it('keeps the point under the cursor fixed', () => {
        const v = { k: 2, x: -100, y: -100 }
        const p: [number, number] = [120, 80]
        const world: [number, number] = [(p[0] - v.x) / v.k, (p[1] - v.y) / v.k]
        const [sx, sy] = toScreen(zoomAt(v, 2, p, B), world)
        expect(sx).toBeCloseTo(p[0])
        expect(sy).toBeCloseTo(p[1])
    })
})

describe('interpolateView', () => {
    it('hits both endpoints and stays valid in between', () => {
        const a = { k: 1, x: 0, y: 0 }
        const b = clampView({ k: 4, x: -900, y: -500 }, B)
        expect(interpolateView(a, b, 0)).toEqual(a)
        const end = interpolateView(a, b, 1)
        expect(end.k).toBeCloseTo(b.k)
        expect(end.x).toBeCloseTo(b.x)
        expect(end.y).toBeCloseTo(b.y)
        for (const t of [0.25, 0.5, 0.75]) {
            const m = interpolateView(a, b, t)
            expect(clampView(m, B).x).toBeCloseTo(m.x)
            expect(clampView(m, B).y).toBeCloseTo(m.y)
        }
    })
})

describe('zoomToSeparate', () => {
    it('zooms until the closest distinct pair is minSep apart, within [floor, cap]', () => {
        // closest pair 0.5 apart → 40px needs k = 80
        expect(zoomToSeparate([[0, 0], [100, 100], [100.5, 100]], 40, 8, 8192)).toBeCloseTo(80)
        expect(zoomToSeparate([[0, 0], [100, 0]], 40, 8, 8192)).toBe(8)
        expect(zoomToSeparate([[0, 0], [0.000001, 0]], 40, 8, 8192)).toBe(8192)
    })

    it('ignores coincident points and falls back to floor with no pair', () => {
        expect(zoomToSeparate([[5, 5], [5, 5]], 40, 8, 8192)).toBe(8)
        expect(zoomToSeparate([], 40, 8, 8192)).toBe(8)
    })
})
