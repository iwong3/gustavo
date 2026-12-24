'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

import { type SortDir, sortStart, TO_WATCH_SORTS, type ToWatchSort, WATCHED_SORTS, type WatchedSort } from '@/lib/watch/list'
import { WATCH_RATINGS } from '@/lib/watch/types'
import { TYPING_DELAY, useUrlView, writeUrl } from 'hooks/use-url-view'
import { oneOf, withViewParams } from 'utils/view-params'

import { useWatchViewStore } from './watch-view-store'

const KINDS = ['movie', 'tv'] as const

/** "imdb", or "imdb-asc" when it's not the way it starts; the usual one is left out. */
const sortParam = <S extends ToWatchSort | WatchedSort>({ sort, dir }: { sort: S; dir: SortDir }, usual: S) =>
    dir !== sortStart(sort) ? `${sort}-${dir}` : sort === usual ? null : sort

function readSort<S extends ToWatchSort | WatchedSort>(param: string | null, sorts: readonly S[], usual: S) {
    const [by, way] = (param ?? '').split('-')
    const sort = oneOf<S, S>(by, sorts, usual)
    return { sort, dir: oneOf<SortDir, SortDir>(way, ['asc', 'desc'], sortStart(sort)) }
}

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
            'type': toWatch.kinds,
            'genre': toWatch.genres,
            'service': toWatch.services,
            'order': sortParam(toWatch, 'added'),
            'watched-type': watched.kinds,
            'rating': watched.ratings,
            'sort': sortParam(watched, 'date'),
        },
        (params) => {
            const { setToWatch, setWatched } = useWatchViewStore.getState()
            setToWatch({
                kinds: KINDS.filter((k) => params.getAll('type').includes(k)),
                genres: params.getAll('genre'),
                services: params.getAll('service'),
                ...readSort(params.get('order'), TO_WATCH_SORTS, 'added'),
            })
            setWatched({
                kinds: KINDS.filter((k) => params.getAll('watched-type').includes(k)),
                // Best first, as in the menu
                ratings: [...WATCH_RATINGS].reverse().filter((r) => params.getAll('rating').includes(r)),
                ...readSort(params.get('sort'), WATCHED_SORTS, 'date'),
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
