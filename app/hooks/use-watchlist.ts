'use client'

import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { useCallback } from 'react'

import { queryKeys } from '@/lib/query-keys'
import {
    draftId, homeList, itemsByList, withEntries, withFreshTitles, withoutTitle, withRating, withState, withTitle, yourEntries,
} from '@/lib/watch/data'
import { seasonUnderway } from '@/lib/watch/progress'
import { titleSlug } from '@/lib/watch/state'
import type {
    MediaTitle, TitleSearchResult, WatchData, WatchEntry, WatchItem, WatchList, WatchRating, WatchState,
} from '@/lib/watch/types'
import {
    deleteWatchItem, fetchTitle, fetchWatchData, pinWatchList, rateTitle, refreshWatchTitles, saveTitle, updateWatchItem,
} from 'utils/api'

const DATA = queryKeys.watch.data
// One at a time, in tap order: each update sends the whole state, so two
// quick taps landing out of order would keep the older one
const mutationBase = { mutationKey: ['watch'], scope: { id: 'watch' } }

export const NEW_STATE: WatchState = { status: 'to_watch', watchedOn: null, progress: null }

// A just-added title is on the list before the server has given it an id, and
// can already be tapped. Changes to it wait for the save (same scope), then
// find its id here.
const newIds = new Map<string, string>()

/** What a change needs to know about the entry it changes. */
type EntryRef = Pick<WatchEntry, 'id' | 'listId' | 'slug'>

function realId({ id }: EntryRef): string {
    if (!id.startsWith('new:')) return id
    const real = newIds.get(id)
    if (!real) throw new Error("This title wasn't saved")
    return real
}

// Worked out once per payload, however many components ask
type Derived = {
    items: Map<string, WatchItem[]>
    bySlug: Map<string, Map<string, WatchItem>>
    yours: Map<string, WatchEntry[]>
}
const derived = new WeakMap<WatchData, Derived>()

function derive(data: WatchData): Derived {
    const known = derived.get(data)
    if (known) return known
    const items = itemsByList(data)
    const bySlug = new Map(Array.from(items, ([id, list]) => [id, new Map(list.map((i) => [i.slug, i]))]))
    const next = { items, bySlug, yours: yourEntries(data) }
    derived.set(data, next)
    return next
}

const NO_ITEMS: WatchItem[] = []
const NO_SLUGS = new Map<string, WatchItem>()
const NO_ENTRIES = new Map<string, WatchEntry[]>()
const NO_LISTS: WatchList[] = []

/** One list (the one Watch opens on, without an id) and everything around it. */
export function useWatchlist(listId?: string | null) {
    const { data, isPending, isError, refetch } = useQuery({ queryKey: DATA, queryFn: fetchWatchData })
    const home = data && homeList(data)
    const list = listId ? data?.lists.find((l) => l.id === listId) : home
    const all = data && derive(data)
    return {
        data,
        lists: data?.lists ?? NO_LISTS,
        home,
        /** Undefined once loaded = deleted, or not theirs to see. */
        list,
        items: (list && all?.items.get(list.id)) ?? NO_ITEMS,
        /** This list's items by title page id ("tv-83867"). */
        bySlug: (list && all?.bySlug.get(list.id)) ?? NO_SLUGS,
        /** Where each title is on all the lists you're on. */
        yours: all?.yours ?? NO_ENTRIES,
        isPending,
        isError,
        refetch,
    }
}

/** Put newer titles on the lists. They're still as old as they were otherwise,
 *  so this doesn't put off their next refetch. */
function showFresh(queryClient: QueryClient, fresh: WatchData['titles']) {
    queryClient.setQueryData<WatchData>(DATA, (d) => d && withFreshTitles(d, fresh), {
        updatedAt: queryClient.getQueryState(DATA)?.dataUpdatedAt,
    })
}

/** A title's page: always fetched again when opened. Its rows follow. */
export function useFreshTitle(slug: string) {
    const queryClient = useQueryClient()
    return useQuery({
        queryKey: queryKeys.watch.title(slug),
        queryFn: async () => {
            const title = await fetchTitle(slug)
            showFresh(queryClient, { [slug]: title })
            return title
        },
        staleTime: 0,
    })
}

/** Opening Watch: missing scores, new episodes and their names, shown as they come in.
 *  Everything else waits until its title is opened. */
export function useRefreshLists(ready: boolean) {
    const queryClient = useQueryClient()
    useQuery({
        queryKey: queryKeys.watch.refresh,
        queryFn: async () => {
            showFresh(queryClient, await refreshWatchTitles())
            return null
        },
        enabled: ready,
        retry: false,
    })
}

const NO_LIST_ITEMS = new Map<string, WatchItem[]>()

/** Every list's items, by list id. */
export function useItemsByList() {
    const { data } = useWatchlist()
    return data ? derive(data).items : NO_LIST_ITEMS
}

const LIST_PATH = /^\/gustavo\/watch\/lists\/(\d+)$/

/** Links to titles that come back to the list they were opened from. */
export function useTitleHref() {
    const listId = usePathname()?.match(LIST_PATH)?.[1]
    return useCallback((slug: string) => `/gustavo/watch/${slug}${listId ? `?list=${listId}` : ''}`, [listId])
}

/** A search result knows only the basics; the rest fills in once it's saved. */
export const asTitle = (t: TitleSearchResult | MediaTitle): MediaTitle => ({
    imdbId: null, endYear: null, runtimeMinutes: null, overview: null, seasons: [], creators: [],
    cast: [], trailerKey: null, providers: [], imdbRating: null, rtScore: null, ...t,
})

/** Add, change, rate and remove titles, and pin a list. All optimistic: the
 *  screen changes on tap, and goes back (with a toast) if the request fails. */
export function useWatchActions() {
    const queryClient = useQueryClient()

    /** Returns the data as it was. */
    const edit = useCallback(
        async (fn: (data: WatchData) => WatchData) => {
            await queryClient.cancelQueries({ queryKey: DATA })
            const before = queryClient.getQueryData<WatchData>(DATA)
            if (before) queryClient.setQueryData<WatchData>(DATA, fn(before))
            return before
        },
        [queryClient]
    )
    /** Put one title back on every list as it was before a failed change. */
    const revert = useCallback(
        (slug: string, before: WatchData | undefined) =>
            before && edit((d) => withEntries(d, slug, before.entries.filter((e) => e.slug === slug))),
        [edit]
    )
    /** Starting a season: its episode names come with the lists' refresh (now, or
     *  on the way back to a list). */
    const getNames = useCallback(
        (listId: string, slug: string) => {
            const data = queryClient.getQueryData<WatchData>(DATA)
            const item = data && derive(data).bySlug.get(listId)?.get(slug)
            const season = item?.status === 'watching' && seasonUnderway(item)
            if (season && !season.names) queryClient.invalidateQueries({ queryKey: queryKeys.watch.refresh })
        },
        [queryClient]
    )
    // Refetch once the last pending change lands; earlier would briefly undo
    // the taps still waiting
    const onSettled = useCallback(() => {
        if (queryClient.isMutating({ mutationKey: ['watch'] }) === 1) {
            queryClient.invalidateQueries({ queryKey: DATA })
        }
    }, [queryClient])

    const { mutate: save } = useMutation({
        ...mutationBase,
        mutationFn: ({ listId, title, state }: { listId: string; title: TitleSearchResult | MediaTitle; state: WatchState }) =>
            saveTitle(listId, title, state),
        onMutate: ({ listId, title, state }) => {
            newIds.delete(draftId(listId, titleSlug(title)))
            return edit((d) => withTitle(d, listId, asTitle(title), state))
        },
        onSuccess: (saved, { listId }) => {
            const { id, slug, createdAt } = saved.entry
            const draft = draftId(listId, slug)
            newIds.set(draft, id)
            // Keep anything changed while the save was on its way
            return edit((d) => ({
                ...d,
                titles: { ...d.titles, [slug]: saved.title },
                entries: d.entries.map((e) => (e.id === draft ? { ...e, id, createdAt } : e)),
            })).then(() => getNames(listId, slug))
        },
        onError: (_e, { title }, before) => revert(titleSlug(title), before),
        onSettled,
        meta: { errorToast: "Couldn't save that title. Try again." },
    })

    const { mutate: update } = useMutation({
        ...mutationBase,
        mutationFn: async ({ entry, state, onlyHere }: { entry: EntryRef; state: WatchState; onlyHere?: boolean }) =>
            updateWatchItem(realId(entry), state, onlyHere),
        onMutate: ({ entry, state, onlyHere }) => edit((d) => withState(d, entry.listId, entry.slug, state, onlyHere)),
        onSuccess: (_r, { entry }) => getNames(entry.listId, entry.slug),
        onError: (_e, { entry }, before) => revert(entry.slug, before),
        onSettled,
        meta: { errorToast: "Couldn't save that change. Try again." },
    })

    const { mutate: remove } = useMutation({
        ...mutationBase,
        mutationFn: async (entry: EntryRef) => deleteWatchItem(realId(entry)),
        onMutate: (entry) => edit((d) => withoutTitle(d, entry.listId, entry.slug)),
        onError: (_e, entry, before) => revert(entry.slug, before),
        onSettled,
        meta: { errorToast: "Couldn't remove that title. Try again." },
    })

    const { mutate: rate } = useMutation({
        ...mutationBase,
        mutationFn: ({ title, rating }: { title: MediaTitle; rating: WatchRating | null }) => rateTitle(title, rating),
        onMutate: ({ title, rating }) => edit((d) => withRating(d, title, rating)),
        onError: (_e, { title }, before) => {
            const old = before?.ratings.find((r) => r.userId === before.userId && r.slug === titleSlug(title))
            return edit((d) => withRating(d, title, old?.rating ?? null))
        },
        onSettled,
        meta: { errorToast: "Couldn't save that rating. Try again." },
    })

    const { mutate: pin } = useMutation({
        ...mutationBase,
        mutationFn: (listId: string | null) => pinWatchList(listId),
        onMutate: (listId) => edit((d) => ({ ...d, pinnedId: listId })),
        onError: (_e, _id, before) => edit((d) => ({ ...d, pinnedId: before?.pinnedId ?? null })),
        onSettled,
        meta: { errorToast: "Couldn't pin that list. Try again." },
    })

    return { save, update, remove, rate, pin }
}
