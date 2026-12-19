'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'

// Minimal Navigation API surface (Chromium; Safari 26.2+) — not in every
// TS DOM lib version, so typed locally
type NavigationLike = {
    currentEntry: { index: number } | null
    entries: () => { url: string | null }[]
}

// Fallback for browsers without the Navigation API: the last pathname we
// rendered before this one. Only approximates the entry behind us (wrong
// after a history pop), so it's used only when the real list is unavailable.
let currentPath: string | null = null
let previousPath: string | null = null

// The pair is mirrored to sessionStorage so a reload (e.g. the one that
// applies an app update) keeps knowing which page is behind it
const PATHS_KEY = 'gus-nav-paths'

function savedPreviousPath(pathname: string): string | null {
    try {
        const [prev, cur] = JSON.parse(sessionStorage.getItem(PATHS_KEY) ?? '[]') as (
            | string
            | null
        )[]
        return cur === pathname ? (prev ?? null) : null
    } catch {
        return null
    }
}

/** Mount once in the app layout (feeds the no-Navigation-API fallback). */
export function useTrackPreviousPath() {
    const pathname = usePathname()
    useEffect(() => {
        if (pathname === currentPath) return
        // First render after a full load: a reload of the same page keeps
        // the previous path it had
        previousPath = currentPath ?? savedPreviousPath(pathname)
        currentPath = pathname
        try {
            sessionStorage.setItem(PATHS_KEY, JSON.stringify([previousPath, currentPath]))
        } catch {}
    }, [pathname])
}

/** Pathname of the history entry directly behind the current one. */
function entryBehindPathname(): string | null {
    const nav = (window as { navigation?: NavigationLike }).navigation
    if (nav?.currentEntry && typeof nav.entries === 'function') {
        const index = nav.currentEntry.index
        const url = index > 0 ? nav.entries()[index - 1]?.url : null
        return url ? new URL(url).pathname : null
    }
    return previousPath
}

/**
 * Leave a page (header back, form cancel/save, delete) for `url`. If `url` is
 * the history entry behind us, pop history instead of replacing — replace
 * would leave a duplicate of `url` behind us, so native swipe-back / browser
 * back would land on the same screen again. Compared by pathname, so a popped
 * entry keeps its original query (e.g. ?from=graphs).
 *
 * A page opened from a home shortcut (?from=home — Add expense, Log workout)
 * exits back to home whatever `url` it asked for, so save/cancel return you
 * to where you started.
 */
export function useExitTo() {
    const router = useRouter()
    return useCallback(
        (requested: string) => {
            const fromHome =
                new URLSearchParams(window.location.search).get('from') === 'home'
            const url = fromHome ? '/gustavo' : requested
            if (entryBehindPathname() === url.split('?')[0]) router.back()
            else router.replace(url)
        },
        [router]
    )
}
