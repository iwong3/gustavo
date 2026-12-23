'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'

import { type ViewValues, withViewParams } from 'utils/view-params'

const RETRY_MS = 5000

/** Set a view's params in the URL, in place. False if the browser refused
 *  (Safari caps URL changes at 100 per 30s). */
export function writeUrl(values: ViewValues): boolean {
    const { pathname, search, hash } = window.location
    const next = withViewParams(search, values)
    if (next === withViewParams(search, {})) return true
    try {
        window.history.replaceState(null, '', pathname + next + hash)
        return true
    } catch {
        return false
    }
}

/**
 * Keeps a page's view (side, filters, sort…) in its URL, so a refresh or a
 * shared link opens exactly what's on screen.
 *
 * The page's own state stays the source: `values` is that state as params, and
 * each change replaces the current history entry (never adds one, so back
 * still leaves the page). When the page opens on a URL that has any of the
 * params, `apply` puts them into the state before the first paint; a param
 * that's missing means that part's default. A plain link keeps whatever the
 * page had in memory. `apply` must check what it's given.
 *
 * - Leave a default out (null) — unless it differs per person ("you", your
 *   Home setting): then always write it, or the link shows others theirs.
 * - `ready`: false until the state can take the params (options loaded).
 * - `delay` (ms): for typed text.
 */
export function useUrlView(
    values: ViewValues,
    apply: (params: URLSearchParams) => void,
    { ready = true, delay = 0 }: { ready?: boolean; delay?: number } = {}
) {
    const wasRead = useRef(false)
    const applied = useRef(false)
    const latest = useRef({ values, apply })
    useLayoutEffect(() => {
        latest.current = { values, apply }
    })

    useLayoutEffect(() => {
        if (!ready || wasRead.current) return
        wasRead.current = true
        const params = new URLSearchParams(window.location.search)
        if (Object.keys(latest.current.values).some((key) => params.has(key))) {
            applied.current = true
            latest.current.apply(params)
        }
    }, [ready])

    const key = JSON.stringify(values)
    useEffect(() => {
        if (!ready) return
        // Just read from the URL: these are still the values from before that
        if (applied.current) {
            applied.current = false
            return
        }
        let timer: ReturnType<typeof setTimeout> | undefined
        const write = () => {
            clearTimeout(timer)
            document.removeEventListener('pointerdown', write, true)
            if (!writeUrl(latest.current.values)) timer = setTimeout(write, RETRY_MS)
        }
        if (!delay) write()
        else {
            timer = setTimeout(write, delay)
            // Before a tap: a URL change during a navigation would cancel it
            document.addEventListener('pointerdown', write, true)
        }
        return () => {
            clearTimeout(timer)
            document.removeEventListener('pointerdown', write, true)
        }
    }, [key, ready, delay])
}

/** For typed text: write once the typing pauses. */
export const TYPING_DELAY = 400
