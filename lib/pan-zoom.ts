/**
 * Pan/zoom view math for a zoomable canvas (the trip map). Pure — the gesture
 * wiring lives in hooks/use-pan-zoom.
 *
 * A view maps world → screen as `screen = world · k + (x, y)`. World units are
 * the canvas's own pixels at k = 1, and the world exactly fills the W×H canvas,
 * so a valid view keeps the world covering the viewport: k ≥ 1 and
 * x ∈ [W − W·k, 0] (same for y). Every function here returns a clamped view.
 */

export type PanZoomView = { k: number; x: number; y: number }

export type PanZoomBounds = { width: number; height: number; minK: number; maxK: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Clamp the scale to [minK, maxK], then the translation so no edge of the
 *  world is pulled inside the viewport. Clamps instead of rejecting, so a
 *  gesture that would overshoot still moves as far as it can. */
export function clampView(v: PanZoomView, b: PanZoomBounds): PanZoomView {
    const k = clamp(v.k, b.minK, b.maxK)
    return {
        k,
        x: clamp(v.x, Math.min(0, b.width - b.width * k), 0),
        y: clamp(v.y, Math.min(0, b.height - b.height * k), 0),
    }
}

/** Zoom by `factor` keeping the world point under screen point `p` fixed
 *  (wheel, double-tap). */
export function zoomAt(v: PanZoomView, factor: number, p: [number, number], b: PanZoomBounds): PanZoomView {
    return pinchStep(v, factor, p, p, b)
}

/** One pinch step, the standard direct-manipulation model: the world point
 *  that was under the fingers' midpoint `from` lands under the new midpoint
 *  `to`, scaled by `factor` (the change in finger distance). Zooms and pans
 *  in one motion, so the map stays glued to the fingers. */
export function pinchStep(
    v: PanZoomView,
    factor: number,
    from: [number, number],
    to: [number, number],
    b: PanZoomBounds
): PanZoomView {
    const wx = (from[0] - v.x) / v.k
    const wy = (from[1] - v.y) / v.k
    const k = clamp(v.k * factor, b.minK, b.maxK)
    return clampView({ k, x: to[0] - wx * k, y: to[1] - wy * k }, b)
}

/** Pan by a screen-space delta. */
export function panBy(v: PanZoomView, dx: number, dy: number, b: PanZoomBounds): PanZoomView {
    return clampView({ k: v.k, x: v.x + dx, y: v.y + dy }, b)
}

/** The view at `t` ∈ [0, 1] on the way from `a` to `b`: scale interpolated
 *  geometrically around the one screen point both views agree on, so an
 *  animated zoom heads straight into its target instead of swinging sideways.
 *  Falls back to a linear pan when the scales match. */
export function interpolateView(a: PanZoomView, b: PanZoomView, t: number): PanZoomView {
    if (Math.abs(a.k - b.k) < 1e-9) {
        return { k: b.k, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    const k = a.k * Math.pow(b.k / a.k, t)
    // Fixed point P: (P − a.x)/a.k = (P − b.x)/b.k
    const px = (b.x * a.k - a.x * b.k) / (a.k - b.k)
    const py = (b.y * a.k - a.y * b.k) / (a.k - b.k)
    return { k, x: px - (px - a.x) * (k / a.k), y: py - (py - a.y) * (k / a.k) }
}

/** How far to let the user zoom: until the closest pair of distinct points
 *  (world units at k = 1) sits `minSepPx` apart on screen, so every dot can be
 *  pulled clear of its neighbour. Clamped to [floor, cap]; `floor` when there's
 *  no such pair. O(n²) — fine for the few hundred dots a trip map holds. */
export function zoomToSeparate(
    points: [number, number][],
    minSepPx: number,
    floor: number,
    cap: number
): number {
    let minD = Infinity
    for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
            const d = Math.hypot(points[i][0] - points[j][0], points[i][1] - points[j][1])
            if (d > 1e-9 && d < minD) minD = d
        }
    }
    if (!Number.isFinite(minD)) return floor
    return Math.min(cap, Math.max(floor, minSepPx / minD))
}
