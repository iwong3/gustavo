'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'

import { queryKeys } from '@/lib/query-keys'
import { titleSlug, type TitleRef } from '@/lib/watch/state'
import type { MediaTitle, TitleSearchResult, WatchItem, WatchState } from '@/lib/watch/types'
import { deleteWatchItem, fetchWatchlist, saveTitle, updateWatchItem } from 'utils/api'

const LIST = queryKeys.watch.list
// One at a time, in tap order: each update sends the whole state, so two
// quick taps landing out of order would keep the older one
const mutationBase = { mutationKey: ['watch'], scope: { id: 'watch' } }

export const NEW_STATE: WatchState = { status: 'to_watch', rating: null, watchedOn: null, progress: null }

// A just-saved title is in the list before the server has given it an id, and
// can already be tapped. Changes to it wait for the save (same scope), then
// find its id here.
const newIds = new Map<string, string>()

function realId(item: WatchItem): string {
    if (!item.id.startsWith('new:')) return item.id
    const id = newIds.get(titleSlug(item.title))
    if (!id) throw new Error("This title wasn't saved")
    return id
}

const sameTitle = (item: WatchItem, t: TitleRef) => titleSlug(item.title) === titleSlug(t)

export function useWatchlist() {
    const { data: items, isPending, isError, refetch } = useQuery({
        queryKey: LIST,
        queryFn: fetchWatchlist,
    })
    /** Saved items by title page id ("tv-83867"). */
    const bySlug = useMemo(() => new Map((items ?? []).map((i) => [titleSlug(i.title), i])), [items])
    return { items: items ?? [], bySlug, isPending, isError, refetch }
}

/** A search result knows only the basics; the rest fills in once it's saved. */
export const asTitle = (t: TitleSearchResult | MediaTitle): MediaTitle => ({
    imdbId: null, endYear: null, runtimeMinutes: null, overview: null, seasons: [], creators: [],
    cast: [], trailerKey: null, providers: [], imdbRating: null, rtScore: null, ...t,
})

/** Save, change and remove titles. All optimistic: the list changes on tap,
 *  and goes back (with a toast) if the request fails. */
export function useWatchActions() {
    const queryClient = useQueryClient()

    const edit = useCallback(
        async (fn: (items: WatchItem[]) => WatchItem[]) => {
            await queryClient.cancelQueries({ queryKey: LIST })
            queryClient.setQueryData<WatchItem[]>(LIST, (items) => fn(items ?? []))
        },
        [queryClient]
    )
    // Refetch once the last pending change lands; earlier would briefly undo
    // the taps still waiting
    const onSettled = useCallback(() => {
        if (queryClient.isMutating({ mutationKey: ['watch'] }) === 1) {
            queryClient.invalidateQueries({ queryKey: LIST })
        }
    }, [queryClient])

    const { mutate: save } = useMutation({
        ...mutationBase,
        mutationFn: ({ title, state }: { title: TitleSearchResult | MediaTitle; state: WatchState }) =>
            saveTitle(title, state),
        onMutate: ({ title, state }) => {
            newIds.delete(titleSlug(title))
            const draft: WatchItem = {
                ...state,
                id: `new:${titleSlug(title)}`,
                createdAt: new Date().toISOString(),
                title: asTitle(title),
            }
            return edit((items) => [draft, ...items.filter((i) => !sameTitle(i, title))])
        },
        onSuccess: (saved, { title }) => {
            newIds.set(titleSlug(title), saved.id)
            // Keep anything changed while the save was on its way
            return edit((items) =>
                items.map((i) =>
                    sameTitle(i, title)
                        ? { ...saved, status: i.status, rating: i.rating, watchedOn: i.watchedOn, progress: i.progress }
                        : i
                )
            )
        },
        onError: (_e, { title }) => edit((items) => items.filter((i) => !sameTitle(i, title))),
        onSettled,
        meta: { errorToast: "Couldn't save that title. Try again." },
    })

    const { mutate: update } = useMutation({
        ...mutationBase,
        mutationFn: async ({ item, state }: { item: WatchItem; state: WatchState }) => updateWatchItem(realId(item), state),
        onMutate: ({ item, state }) => edit((items) => items.map((i) => (sameTitle(i, item.title) ? { ...i, ...state } : i))),
        // Back to what it was before this tap
        onError: (_e, { item }) => edit((items) => items.map((i) => (sameTitle(i, item.title) ? item : i))),
        onSettled,
        meta: { errorToast: "Couldn't save that change. Try again." },
    })

    const { mutate: remove } = useMutation({
        ...mutationBase,
        mutationFn: async (item: WatchItem) => deleteWatchItem(realId(item)),
        onMutate: (item) => edit((items) => items.filter((i) => !sameTitle(i, item.title))),
        onError: (_e, item) => edit((items) => [item, ...items.filter((i) => !sameTitle(i, item.title))]),
        onSettled,
        meta: { errorToast: "Couldn't remove that title. Try again." },
    })

    return { save, update, remove }
}
