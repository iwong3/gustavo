'use client'

import { Box } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'

import { queryKeys, staleTimes } from '@/lib/query-keys'
import { canEditTitles, draftId, listName, sameState, sharedWith, stateOf, titlesOnYourLists, withAgain } from '@/lib/watch/data'
import { isToWatch } from '@/lib/watch/list'
import { isAllSeen, withStatus } from '@/lib/watch/progress'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchEntry, WatchItem, WatchList, WatchRating, WatchState } from '@/lib/watch/types'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { RefineActions } from 'components/menu/refine-parts'
import { PullToRefresh } from 'components/pull-to-refresh'
import SidePager, { SETTLE_MS } from 'components/side-pager/side-pager'
import { WatchListSkeleton } from 'components/skeleton/watch-skeletons'
import { showToast, useToastStore } from 'components/toast-store'
import { useExitTo } from 'hooks/use-exit-to'
import { asTitle, NEW_STATE, useRefreshLists, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useRegisterFab } from 'providers/fab-provider'
import { fetchTitle } from 'utils/api'

import { RatePrompt } from './rate-prompt'
import type { LogWatched } from './search-results'
import { signTitle } from './sign-title'
import { ToWatchSide } from './to-watch-side'
import { WatchSearchField, WatchSearchResults } from './watch-search'
import { Faces, listTintSx } from './watch-bits'
import { useHomeListUrl, useWatchUrlView } from './watch-url-view'
import { ToWatchRefinePanel, WatchedRefinePanel, WatchRefineButton } from './watch-refine'
import { useRefineCount, useWatchViewStore, type WatchSide } from './watch-view-store'
import { WatchedSide } from './watched-side'

export const LISTS_URL = '/gustavo/watch/lists'

const SIDES = ['to_watch', 'watched'] as const satisfies readonly [WatchSide, WatchSide]
const PAD_X = 2
const PAD_TOP = 16
const FRESH_MS = 2000

const toTop = () => document.getElementById('main-scroll')?.scrollTo({ top: 0 })

/**
 * One list. Two sides, as on Home — Watchlist and Watched — that you swipe
 * between or switch with the header's rail (WatchSideRail). One field on top
 * searches your lists and everything else; adding a title brings the list
 * back with it on top. The + goes to that field. The list's name opens all
 * lists. On a list you can't edit there's nothing to add or tick. See
 * .claude/docs/watch.md.
 */
export function WatchListView({ listId }: {
    /** Null = the one Watch opens on. */
    listId: string | null
}) {
    const router = useRouter()
    const exitTo = useExitTo()
    const queryClient = useQueryClient()
    const { data, list, lists, items, yours, isPending, isError, refetch } = useWatchlist(listId)
    useRefreshLists(!!data)
    const { save, update, remove, rate } = useWatchActions()
    const canEdit = canEditTitles(list?.role ?? null)
    const id = list?.id
    const openList = useWatchViewStore((s) => s.openList)
    useLayoutEffect(() => {
        if (id) openList(id)
    }, [id, openList])
    useWatchUrlView(id)
    useHomeListUrl(id, !listId)
    const side = useWatchViewStore((s) => s.side) ?? 'to_watch'
    const searching = useWatchViewStore((s) => s.search.trim() !== '')
    const setSearch = useWatchViewStore((s) => s.setSearch)
    const leaving = useWatchViewStore((s) => s.leaving)
    const endLeaving = useWatchViewStore((s) => s.endLeaving)
    const setOnlyMine = useWatchViewStore((s) => s.setOnlyMine)
    const fresh = useWatchViewStore((s) => s.fresh)
    const setFresh = useWatchViewStore((s) => s.setFresh)
    const refining = useWatchViewStore((s) => s.refining)
    const setRefining = useWatchViewStore((s) => s.setRefining)
    const resetWatched = useWatchViewStore((s) => s.resetWatched)
    const resetToWatch = useWatchViewStore((s) => s.resetToWatch)
    const refineCount = useRefineCount(side)
    const fieldRef = useRef<HTMLInputElement>(null)
    const asking = useWatchViewStore((s) => s.asking)
    const setAsking = useWatchViewStore((s) => s.setAsking)

    const openSearch = useCallback(() => {
        toTop()
        // In the tap itself, or iOS won't bring up the keyboard
        fieldRef.current?.focus({ preventScroll: true })
    }, [])
    // The rating bar takes the FAB's corner while it's up
    useRegisterFab(asking || searching || refining || !canEdit ? null : openSearch)
    useEffect(
        () => () => {
            // Leaving the page is an answer too
            setAsking(null)
            setRefining(false)
            // Opening a title keeps the search for coming back; leaving Watch
            // ends it. The URL has changed only after this commit.
            setTimeout(() => {
                if (window.location.pathname.startsWith('/gustavo/watch')) return
                setSearch('')
                setOnlyMine(false)
            }, 0)
        },
        [setAsking, setRefining, setSearch, setOnlyMine]
    )
    useEffect(() => {
        if (!leaving) return
        // The keyboard would cover the side you went to
        fieldRef.current?.blur()
        // A little after the slide, so they're hidden by then
        const t = setTimeout(endLeaving, SETTLE_MS + 50)
        return () => clearTimeout(t)
    }, [leaving, endLeaving])
    useEffect(() => {
        if (!fresh) return
        const t = setTimeout(() => setFresh(null), FRESH_MS)
        return () => clearTimeout(t)
    }, [fresh, setFresh])

    /** A title's entries on the lists you can edit, which watched reaches. */
    const editable = useCallback(
        (slug: string) =>
            (yours.get(slug) ?? []).filter((e) => canEditTitles(lists.find((l) => l.id === e.listId)?.role ?? null)),
        [yours, lists]
    )
    const latestEditable = useRef(editable)
    useEffect(() => {
        latestEditable.current = editable
    }, [editable])
    const onAdd = useCallback(
        (found: TitleSearchResult) => {
            if (!id) return
            const slug = titleSlug(found)
            const view = useWatchViewStore.getState()
            // Back to the list, with nothing hiding the new title
            fieldRef.current?.blur()
            view.setSearch('')
            view.resetToWatch()
            toTop()
            setFresh(slug)
            // Seen already: it goes back on, and stays in Watched as it was
            const seen = yours.get(slug)?.find((e) => e.listId === id)
            if (seen) {
                update({ entry: seen, state: withAgain(seen, true), onlyHere: true })
                showToast(`Added ${found.title}`, 'success', {
                    label: 'Undo',
                    onClick: () => update({ entry: seen, state: stateOf(seen), onlyHere: true }),
                })
                return
            }
            save({ listId: id, title: found, state: NEW_STATE })
            const added = { id: draftId(id, slug), listId: id, slug }
            showToast(`Added ${found.title}`, 'success', { label: 'Undo', onClick: () => remove(added) })
        },
        [id, remove, save, setFresh, update, yours]
    )
    /** With several lists, picking them stays on the results. */
    const onList = useCallback(
        (found: TitleSearchResult, to: WatchList, on: boolean) => {
            fieldRef.current?.blur()
            const entries = yours.get(titleSlug(found)) ?? []
            const entry = entries.find((e) => e.listId === to.id)
            const toWatch = side === 'to_watch'
            if (on) {
                if (entry) return update({ entry, state: withAgain(entry, true), onlyHere: true })
                // Seen it on a list of yours? Then it's watched on this one too,
                // and still to watch when that's the side it's added from
                const seen = entries.find((e) => e.status === 'watched')
                return save({ listId: to.id, title: found, state: seen ? withAgain(seen, toWatch) : NEW_STATE })
            }
            if (!entry) return
            if (toWatch && entry.againAt) {
                // Off the watchlist only: that it's been watched stays
                update({ entry, state: withAgain(entry, false), onlyHere: true })
                showToast(`Removed from ${listName(to)}`, 'success', {
                    label: 'Undo',
                    onClick: () => update({ entry, state: stateOf(entry), onlyHere: true }),
                })
                return
            }
            remove(entry)
            showToast(`Removed from ${listName(to)}`, 'success', {
                label: 'Undo',
                onClick: () => save({ listId: to.id, title: found, state: stateOf(entry) }),
            })
        },
        [remove, save, side, update, yours]
    )
    /** Each list back to how it had a title; gone from `addedTo` if it wasn't there. */
    const putBack = useCallback(
        (slug: string, before: WatchEntry[], addedTo: string | undefined) => {
            for (const now of latestEditable.current(slug)) {
                const old = before.find((e) => e.listId === now.listId)
                if (old && !sameState(old, now)) {
                    update({ entry: now, state: stateOf(old), onlyHere: true })
                } else if (!old && now.listId === addedTo) remove(now)
            }
        },
        [remove, update]
    )
    // Adding to Watched stays on the results, for the next one. Everything about
    // a title waits for its seasons, so it all lands in the order it was tapped.
    const log = useMemo<Omit<LogWatched, 'ratings'>>(() => {
        // A watched show has every episode seen, and search results don't know
        // the seasons
        const full = (found: TitleSearchResult) =>
            found.mediaType === 'movie'
                ? Promise.resolve(asTitle(found))
                : queryClient
                      .fetchQuery({ queryKey: queryKeys.watch.title(titleSlug(found)), queryFn: () => fetchTitle(titleSlug(found)), staleTime: staleTimes.long })
                      .catch(() => asTitle(found))
        return {
            onWatched: async (found, on) => {
                fieldRef.current?.blur()
                const title = await full(found)
                if (!id) return
                const entry = latestEditable.current(titleSlug(found)).find((e) => e.listId === id)
                const state = withStatus({ status: 'to_watch', watchedOn: null, progress: null, title }, 'watched', on)
                if (entry) update({ entry, state })
                else save({ listId: id, title, state })
            },
            onTakeBack: async (found, before) => {
                await full(found)
                putBack(titleSlug(found), before, id)
            },
            onRate: async (found, rating) => rate({ title: await full(found), rating }),
        }
    }, [id, putBack, queryClient, rate, save, update])

    const onUpdate = useCallback(
        (item: WatchItem, state: WatchState) => {
            if (state.status === 'watched') {
                const season = isAllSeen({ title: item.title, progress: state.progress }) ? undefined : state.progress?.season
                // Both sit above the dock
                useToastStore.getState().dismiss()
                setAsking({ slug: item.slug, title: item.title, before: editable(item.slug), season })
            } else if (state.progress) {
                setAsking(null)
                const { season, episode } = state.progress
                showToast(`Watched S${season} E${episode} of ${item.title.title}`, 'success', {
                    label: 'Undo',
                    onClick: () => update({ entry: item, state: stateOf(item), onlyHere: true }),
                })
            }
            update({ entry: item, state })
        },
        [editable, update, setAsking]
    )
    const closeAsking = useCallback(() => setAsking(null), [setAsking])
    const onRefresh = useCallback(
        () => {
            // Goes on after the spinner; its titles show as they come in
            void queryClient.invalidateQueries({ queryKey: queryKeys.watch.refresh })
            return queryClient.invalidateQueries({ queryKey: queryKeys.watch.data })
        },
        [queryClient]
    )

    const onRate = (rating: WatchRating) => {
        if (asking) rate({ title: asking.title, rating })
        setAsking(null)
    }
    const onUndo = () => {
        if (asking) putBack(asking.slug, asking.before, undefined)
        setAsking(null)
    }

    // For search's "On your lists": this list's own copy of a title first
    const yourItems = useMemo(
        () => (data && (searching || leaving) ? titlesOnYourLists(data, id) : []),
        [data, id, searching, leaving]
    )
    const people = useMemo(
        () => (list && (list.participants.length > 1 || !list.role) ? list.participants : null),
        [list]
    )

    const several = lists.filter((l) => l.role !== null).length > 1

    // A Watchlist you run together: no room for names here, so "Watch" + faces
    const together = list ? sharedWith(list) : []
    const header = (
        <HeaderTitle
            title={!list || together.length ? 'Watch' : listName(list)}
            after={together.length > 0 && <Faces people={together} size={20} />}
            look={signTitle(list?.color)}
            onTitleClick={list ? () => (listId ? exitTo(LISTS_URL) : router.push(LISTS_URL)) : undefined}
        />
    )
    useEffect(() => router.prefetch(LISTS_URL), [router])

    if (isPending) return <>{header}<WatchListSkeleton /></>
    if (!list) {
        const failed = isError && !data
        return (
            <>
                {header}
                <GoneState
                    title={failed ? "Couldn't load your lists" : "This list isn't here any more"}
                    action={
                        failed
                            ? { label: 'Try again', onClick: () => refetch() }
                            : { label: 'Back to lists', onClick: () => exitTo(LISTS_URL) }
                    }
                />
            </>
        )
    }

    /** Search results take the place of the side they're searched from, so a
     *  swipe still goes to the other one. */
    const resultsOr = (on: WatchSide, page: ReactNode) => {
        const left = leaving?.side === on ? leaving.search : undefined
        if (left === undefined && !(searching && side === on)) return page
        const watched = on === 'watched'
        return (
            <WatchSearchResults
                key={`search-${on}`}
                items={items}
                yourItems={yourItems}
                several={several}
                choose={watched}
                leaving={left}
                listId={list.id}
                yours={yours}
                lists={lists}
                onAdd={canEdit ? onAdd : undefined}
                onList={canEdit ? onList : undefined}
                log={canEdit && watched ? log : undefined}
            />
        )
    }

    return (
        <>
            {header}
            <PullToRefresh onRefresh={onRefresh} sx={{ minHeight: '100%', width: '100%' }}>
                <Box sx={{ ...listTintSx(list.color), width: '100%', boxSizing: 'border-box', paddingX: PAD_X, paddingTop: `${PAD_TOP}px`, paddingBottom: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <WatchSearchField
                        inputRef={fieldRef}
                        canAdd={canEdit}
                        several={several}
                        choose={side === 'watched'}
                        beside={
                            <WatchRefineButton
                                side={side}
                                // It doesn't touch search results
                                shown={!searching && items.some(side === 'watched' ? (i) => i.status === 'watched' : isToWatch)}
                                onOpen={closeAsking}
                            />
                        }
                    />
                    {refining ? (
                        side === 'watched' ? <WatchedRefinePanel items={items} /> : <ToWatchRefinePanel items={items} />
                    ) : (
                        <SidePager
                            store={useWatchViewStore}
                            sides={SIDES}
                            pages={[
                                resultsOr('to_watch', <ToWatchSide key="to_watch" items={items} onUpdate={canEdit ? onUpdate : undefined} />),
                                resultsOr('watched', <WatchedSide key="watched" items={items} people={people} />),
                            ]}
                            padX={PAD_X}
                            topGap={PAD_TOP}
                        />
                    )}
                </Box>
            </PullToRefresh>
            {refining && <RefineActions count={refineCount} onReset={side === 'watched' ? resetWatched : resetToWatch} onDone={() => setRefining(false)} />}
            {asking && (
                <RatePrompt
                    askKey={asking.slug}
                    title={asking.title.title}
                    season={asking.season}
                    onClose={closeAsking}
                    onRate={onRate}
                    onUndo={onUndo}
                />
            )}
        </>
    )
}
