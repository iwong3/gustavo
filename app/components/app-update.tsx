'use client'

import { useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { useToastStore } from 'components/toast-store'
import { UpdatePill } from 'components/update-pill'

/*
 * Picking up a new deploy without force-closing the app (code-guide § PWA).
 *
 * The browser only re-checks sw.js on a full page load, and an open PWA never
 * does one — Next swaps pages in place and iOS resumes it from memory. So:
 *
 * 1. CHECK — registration.update() on resume, on page changes and every few
 *    minutes, throttled. Background only; nothing waits on it.
 * 2. DOWNLOAD — a new service worker installs (precaching the new version's
 *    chunks) and WAITS (next.config skipWaiting: false). The open page keeps
 *    running the old version, with its own chunks still cached.
 * 3. APPLY — tell the waiting worker to take over, then reload, at a moment a
 *    reload goes unnoticed: right after a page change, while the app is
 *    hidden, or on reopening after a while away. Or tap the UpdatePill.
 *    Never while a form is open ([data-form-open]) or a save is in flight.
 */

const CHECK_THROTTLE_MS = 60_000
const PERIODIC_CHECK_MS = 10 * 60_000
// Reopened after at least this long away → apply straight away (looks like a launch)
const AWAY_APPLY_MS = 30_000
// Reload anyway if the worker swap doesn't report back in time
const SWAP_TIMEOUT_MS = 3_000

// Identifies this build. The newest page to load records it, so a stale page
// restored from the back/forward cache can tell it's out of date.
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_TIME ?? 'dev'
const BUILD_KEY = 'gus-build'
const CHUNK_RELOAD_KEY = 'gus-chunk-reload'

const isFormOpen = () => !!document.querySelector('[data-form-open]')

const CHUNK_ERROR =
    /ChunkLoadError|Loading (CSS )?chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i

export default function AppUpdate() {
    const pathname = usePathname()
    const queryClient = useQueryClient()
    const otherToast = useToastStore((s) => s.toast)

    const [ready, setReady] = useState(false)
    const [dismissed, setDismissed] = useState(false)
    const [updating, setUpdating] = useState(false)
    const [formOpen, setFormOpen] = useState(false)

    const regRef = useRef<ServiceWorkerRegistration | null>(null)
    const readyRef = useRef(false)
    const applyingRef = useRef(false)
    const lastCheckRef = useRef(0)
    const hiddenAtRef = useRef<number | null>(null)
    const firstPathRef = useRef(true)
    const unsubIdleRef = useRef<(() => void) | null>(null)

    const markReady = useCallback(() => {
        readyRef.current = true
        setFormOpen(isFormOpen()) // before the pill's first render
        setReady(true)
    }, [])

    /** Switch to the new version now: hand over to the waiting worker, reload. */
    const apply = useCallback(() => {
        if (applyingRef.current) return
        applyingRef.current = true
        setUpdating(true)
        let done = false
        const reload = () => {
            if (done) return
            done = true
            window.location.reload()
        }
        const waiting = regRef.current?.waiting
        // No waiting worker (another tab already switched, or the dev
        // simulation): the reload alone picks up the new version
        if (!waiting) return reload()
        navigator.serviceWorker.addEventListener('controllerchange', reload, { once: true })
        setTimeout(reload, SWAP_TIMEOUT_MS)
        waiting.postMessage({ type: 'SKIP_WAITING' })
    }, [])

    /** Apply if nothing would be lost; a save in flight defers it until it lands. */
    const applyIfSafe = useCallback(() => {
        if (!readyRef.current || applyingRef.current || isFormOpen()) return
        if (queryClient.isMutating() === 0) return apply()
        if (unsubIdleRef.current) return
        const cache = queryClient.getMutationCache()
        unsubIdleRef.current = cache.subscribe(() => {
            if (queryClient.isMutating() > 0) return
            unsubIdleRef.current?.()
            unsubIdleRef.current = null
            if (!isFormOpen()) apply()
        })
    }, [apply, queryClient])

    const check = useCallback(() => {
        const reg = regRef.current
        if (!reg || readyRef.current) return
        if (Date.now() - lastCheckRef.current < CHECK_THROTTLE_MS) return
        lastCheckRef.current = Date.now()
        reg.update().catch(() => {})
    }, [])

    // Find the registration (next-pwa registers it) and watch for a new
    // version finishing its download. `controller` set = this is an update,
    // not the very first install.
    useEffect(() => {
        if (!('serviceWorker' in navigator)) return
        let cancelled = false
        // We register the worker ourselves: next-pwa's `register: true` injects
        // into the Pages Router's main.js, which App Router pages never load —
        // so nothing registered it and `ready` below never resolved. sw.js only
        // exists in production builds.
        if (process.env.NODE_ENV === 'production') {
            navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {})
        }
        const markIfWaiting = (reg: ServiceWorkerRegistration) => {
            if (reg.waiting && navigator.serviceWorker.controller) markReady()
        }
        navigator.serviceWorker.ready.then((reg) => {
            if (cancelled) return
            regRef.current = reg
            const watch = (worker: ServiceWorker | null) => {
                worker?.addEventListener('statechange', () => {
                    if (worker.state === 'installed') markIfWaiting(reg)
                })
            }
            markIfWaiting(reg)
            // A cold launch's own sw.js check usually finds the new version
            // before we get here — its updatefound has already fired and it's
            // still installing (precaching takes seconds). Watch that one too,
            // or the update goes unflagged for the whole session.
            watch(reg.installing)
            reg.addEventListener('updatefound', () => watch(reg.installing))
        })
        return () => {
            cancelled = true
        }
    }, [markReady])

    // Page change: the moment to apply (a reload right after you navigated
    // keeps history exactly as Next left it); otherwise a chance to check
    useEffect(() => {
        if (firstPathRef.current) {
            firstPathRef.current = false
            return
        }
        if (readyRef.current) applyIfSafe()
        else check()
    }, [pathname, applyIfSafe, check])

    // Hidden: apply unseen. Reopened: apply if away a while, else check.
    useEffect(() => {
        const onVisibility = () => {
            if (document.visibilityState === 'hidden') {
                hiddenAtRef.current = Date.now()
                applyIfSafe()
                return
            }
            const away = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0
            hiddenAtRef.current = null
            if (readyRef.current && away >= AWAY_APPLY_MS) applyIfSafe()
            else check()
        }
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') check()
        }, PERIODIC_CHECK_MS)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
            clearInterval(interval)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [applyIfSafe, check])

    // Back/forward cache: swiping back can restore a page from before the
    // update, frozen with the old version — reload it onto the current one
    useEffect(() => {
        try {
            localStorage.setItem(BUILD_KEY, BUILD_ID)
        } catch {}
        const onPageShow = (e: PageTransitionEvent) => {
            if (!e.persisted) return
            let latest: string | null = null
            try {
                latest = localStorage.getItem(BUILD_KEY)
            } catch {}
            if (latest && latest !== BUILD_ID) window.location.reload()
        }
        window.addEventListener('pageshow', onPageShow)
        return () => window.removeEventListener('pageshow', onPageShow)
    }, [])

    // Safety net: a piece of the app that won't load (gone after a deploy)
    // gets a reload instead of a broken screen — at most once per 10s
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production') return
        const recover = (message: string) => {
            if (!CHUNK_ERROR.test(message)) return
            const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) ?? 0)
            if (Date.now() - last < 10_000) return
            sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
            window.location.reload()
        }
        const onError = (e: ErrorEvent) => recover(`${e.error?.name ?? ''} ${e.message ?? ''}`)
        const onRejection = (e: PromiseRejectionEvent) => {
            const r = e.reason as { name?: string; message?: string } | undefined
            recover(`${r?.name ?? ''} ${r?.message ?? String(e.reason)}`)
        }
        window.addEventListener('error', onError)
        window.addEventListener('unhandledrejection', onRejection)
        return () => {
            window.removeEventListener('error', onError)
            window.removeEventListener('unhandledrejection', onRejection)
        }
    }, [])

    // While the pill could show, keep track of whether a form is on screen
    // (forms open as pages or drawers, so watch the DOM, not the route)
    useEffect(() => {
        if (!ready || dismissed) return
        const sync = () => setFormOpen(isFormOpen())
        const observer = new MutationObserver(sync)
        observer.observe(document.body, { childList: true, subtree: true })
        const t = setTimeout(sync, 0)
        return () => {
            clearTimeout(t)
            observer.disconnect()
        }
    }, [ready, dismissed])

    // Dev: window.__simulateAppUpdate() shows the pill and arms the
    // apply-on-navigation path without a service worker
    useEffect(() => {
        if (process.env.NODE_ENV === 'production') return
        const w = window as { __simulateAppUpdate?: () => void }
        w.__simulateAppUpdate = markReady
        return () => {
            delete w.__simulateAppUpdate
        }
    }, [markReady])

    useEffect(() => () => unsubIdleRef.current?.(), [])

    const showPill = ready && !dismissed && (updating || (!formOpen && !otherToast))
    if (!showPill || typeof document === 'undefined') return null

    return createPortal(
        <UpdatePill updating={updating} onUpdate={applyIfSafe} onDismiss={() => setDismissed(true)} />,
        document.body
    )
}
