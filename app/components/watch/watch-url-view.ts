'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

import { type SortDir, sortStart, WATCHED_SORTS } from '@/lib/watch/list'
import { WATCH_RATINGS } from '@/lib/watch/types'
import { TYPING_DELAY, useUrlView, writeUrl } from 'hooks/use-url-view'
import { oneOf, withViewParams } from 'utils/view-params'

import { useWatchViewStore } from './watch-view-store'

const KINDS = ['movie', 'tv'] as const

/** Watch's side, filters and search, in the URL. `listId`: the list on screen,
 *  once it's loaded. */
export function useWatchUrlView(listId: string | undefined) {
    const side = useWatchViewStore((s) => s.side)
    const toWatch = useWatchViewStore((s) => s.toWatch)
    const watched = useWatchViewStore((s) => s.watched)
    const search = useWatchViewStore((s) => s.search)
    const onlyMine = useWatchViewStore((s) => s.onlyMine)
    // Opening another list clears the filters, so read the URL after that
    const ready = useWatchViewStore((s) => !!listId && s.listId === listId)

    // Right away, so the loading page is the right side's
    useUrlView({ side: side === 'watched' ? side : null }, (params) =>
        useWatchViewStore.getState().setSide(params.get('side') === 'watched' ? 'watched' : 'to_watch')
    )
    useUrlView(
        {
            'type': toWatch.kind,
            'imdb': toWatch.minImdb ? String(toWatch.minImdb) : null,
            'genre': toWatch.genre,
            'watched-type': watched.kinds,
            'rating': watched.ratings,
            'sort': watched.dir !== sortStart(watched.sort) ? `${watched.sort}-${watched.dir}` : watched.sort === 'date' ? null : watched.sort,
        },
        (params) => {
            const { setToWatch, setWatched } = useWatchViewStore.getState()
            const minImdb = Number(params.get('imdb'))
            setToWatch({
                kind: oneOf(params.get('type'), KINDS, null),
                minImdb: minImdb > 0 && minImdb <= 10 ? minImdb : 0,
                genre: params.get('genre'),
            })
            const [by, way] = (params.get('sort') ?? '').split('-')
            const sort = oneOf(by, WATCHED_SORTS, 'date')
            setWatched({
                kinds: KINDS.filter((k) => params.getAll('watched-type').includes(k)),
                // Best first, as in the menu
                ratings: [...WATCH_RATINGS].reverse().filter((r) => params.getAll('rating').includes(r)),
                sort,
                dir: oneOf<SortDir, SortDir>(way, ['asc', 'desc'], sortStart(sort)),
            })
        },
        { ready }
    )
    // After the side: setting that ends a search
    useUrlView(
        { q: search.trim() || null, in: onlyMine && side === 'watched' ? 'yours' : null },
        (params) => {
            const { setSearch, setOnlyMine } = useWatchViewStore.getState()
            setSearch(params.get('q') ?? '')
            setOnlyMine(params.get('in') === 'yours')
        },
        { ready, delay: TYPING_DELAY }
    )
}

let pageLoaded = false

/**
 * /gustavo/watch opens on your own list, so its URL names the list too. A link
 * from someone else goes to that list's page (or says you can't see it). Only
 * when the app opens on that URL: coming back to Watch after choosing another
 * list to open on shows the new one.
 */
export function useHomeListUrl(homeId: string | undefined, enabled: boolean): void {
    const router = useRouter()
    useEffect(() => {
        if (!enabled) pageLoaded = true
        if (!enabled || !homeId) return
        const asked = new URLSearchParams(window.location.search).get('list')
        const first = !pageLoaded
        pageLoaded = true
        if (first && asked && /^\d+$/.test(asked) && asked !== homeId) {
            router.replace(`/gustavo/watch/lists/${asked}${withViewParams(window.location.search, { list: null })}`)
            return
        }
        writeUrl({ list: homeId })
    }, [enabled, homeId, router])
}
