'use client'

import { Box } from '@mui/material'
import { IconDeviceTv } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'

import { colors, watchColors } from '@/lib/colors'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import { withStatus } from '@/lib/watch/progress'
import { titleSlug } from '@/lib/watch/state'
import type { TitleSearchResult, WatchItem, WatchRating, WatchState } from '@/lib/watch/types'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { PullToRefresh } from 'components/pull-to-refresh'
import SidePager from 'components/side-pager/side-pager'
import { WatchListSkeleton } from 'components/skeleton/watch-skeletons'
import { showToast } from 'components/toast-store'
import { RatePrompt } from 'components/watch/rate-prompt'
import { ToWatchSide } from 'components/watch/to-watch-side'
import { WatchSearchField, WatchSearchResults } from 'components/watch/watch-search'
import { useWatchViewStore, type WatchSide } from 'components/watch/watch-view-store'
import { WatchedSide } from 'components/watch/watched-side'
import { asTitle, NEW_STATE, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useRegisterFab } from 'providers/fab-provider'
import { fetchTitle } from 'utils/api'

const SIDES = ['to_watch', 'watched'] as const satisfies readonly [WatchSide, WatchSide]
const PAD_X = 2
const PAD_TOP = 16
const FRESH_MS = 2000

const toTop = () => document.getElementById('main-scroll')?.scrollTo({ top: 0 })

/**
 * Watch: your movies and shows. Two sides, as on Home — To watch and Watched —
 * that you swipe between or switch with the header's rail (WatchSideRail).
 * One field on top searches your list and everything else; adding a title
 * brings the list back with it on top. The + goes to that field. See
 * .claude/docs/watch.md.
 */
export default function WatchPage() {
    const queryClient = useQueryClient()
    const { items, bySlug, isPending, isError, refetch } = useWatchlist()
    const { save, update, remove } = useWatchActions()
    const side = useWatchViewStore((s) => s.side) ?? 'to_watch'
    const searching = useWatchViewStore((s) => s.search.trim() !== '')
    const setSearch = useWatchViewStore((s) => s.setSearch)
    const fresh = useWatchViewStore((s) => s.fresh)
    const setFresh = useWatchViewStore((s) => s.setFresh)
    const fieldRef = useRef<HTMLInputElement>(null)
    const asking = useWatchViewStore((s) => s.asking)
    const setAsking = useWatchViewStore((s) => s.setAsking)

    const openSearch = useCallback(() => {
        toTop()
        // In the tap itself, or iOS won't bring up the keyboard
        fieldRef.current?.focus({ preventScroll: true })
    }, [])
    // The rating bar takes the FAB's corner while it's up
    useRegisterFab(asking || searching ? null : openSearch)
    useEffect(
        () => () => {
            // Leaving the page is an answer too
            setAsking(null)
            // Opening a title keeps the search for coming back; leaving Watch
            // ends it. The URL has changed only after this commit.
            setTimeout(() => {
                if (!window.location.pathname.startsWith('/gustavo/watch')) setSearch('')
            }, 0)
        },
        [setAsking, setSearch]
    )
    // Switching sides mid-search means you want to see that side
    const lastSide = useRef(side)
    useEffect(() => {
        if (lastSide.current !== side) setSearch('')
        lastSide.current = side
    }, [side, setSearch])
    useEffect(() => {
        if (!fresh) return
        const t = setTimeout(() => setFresh(null), FRESH_MS)
        return () => clearTimeout(t)
    }, [fresh, setFresh])

    const onAdd = useCallback(
        async (found: TitleSearchResult, watchedOn: string | null) => {
            const slug = titleSlug(found)
            const view = useWatchViewStore.getState()
            // Back to the list, with nothing hiding the new title
            fieldRef.current?.blur()
            view.setSearch('')
            view.setToWatch({ kind: null, minImdb: 0, genre: null })
            view.setWatched({ kind: null, rating: null })
            toTop()
            if (!watchedOn) {
                setFresh(slug)
                save({ title: found, state: NEW_STATE })
                const draft: WatchItem = { ...NEW_STATE, id: `new:${slug}`, createdAt: '', title: asTitle(found) }
                showToast(`Added ${found.title}`, 'success', { label: 'Undo', onClick: () => remove(draft) })
                return
            }
            // A watched show has every episode seen, and search results don't
            // know the seasons
            const title =
                found.mediaType === 'tv'
                    ? await queryClient
                          .fetchQuery({ queryKey: queryKeys.watch.title(slug), queryFn: () => fetchTitle(slug), staleTime: staleTimes.long })
                          .catch(() => asTitle(found))
                    : asTitle(found)
            const blank: WatchItem = { ...NEW_STATE, id: '', createdAt: '', title }
            save({ title, state: withStatus(blank, 'watched', watchedOn) })
            setAsking(blank)
        },
        [queryClient, remove, save, setAsking, setFresh]
    )

    const onUpdate = useCallback(
        (item: WatchItem, state: WatchState) => {
            update({ item, state })
            if (state.status === 'watched') setAsking(item)
        },
        [update, setAsking]
    )
    const closeAsking = useCallback(() => setAsking(null), [setAsking])
    const onRefresh = useCallback(
        () => queryClient.invalidateQueries({ queryKey: queryKeys.watch.list }),
        [queryClient]
    )

    // The title asked about, as it is now; `asking` is how it was
    const asked = asking && items.find((i) => titleSlug(i.title) === titleSlug(asking.title))
    const onRate = (rating: WatchRating) => {
        if (asked) {
            const { status, watchedOn, progress } = asked
            update({ item: asked, state: { status, watchedOn, progress, rating } })
        }
        setAsking(null)
    }
    const onUndo = () => {
        if (asked && !asking.id) {
            remove(asked)
        } else if (asked) {
            const { status, rating, watchedOn, progress } = asking
            update({ item: asked, state: { status, rating, watchedOn, progress } })
        }
        setAsking(null)
    }

    const header = (
        <HeaderTitle
            icon={<IconDeviceTv size={18} stroke={2} color={colors.primaryBlack} />}
            title="Watch"
            color={watchColors.tint}
        />
    )
    if (isPending) return <>{header}<WatchListSkeleton /></>
    if (isError && items.length === 0) {
        return (
            <>
                {header}
                <GoneState title="Couldn't load your list" action={{ label: 'Try again', onClick: () => refetch() }} />
            </>
        )
    }

    return (
        <>
            {header}
            <PullToRefresh onRefresh={onRefresh} sx={{ minHeight: '100%', width: '100%' }}>
                <Box sx={{ width: '100%', boxSizing: 'border-box', paddingX: PAD_X, paddingTop: `${PAD_TOP}px`, paddingBottom: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <WatchSearchField inputRef={fieldRef} />
                    {searching ? (
                        <WatchSearchResults items={items} bySlug={bySlug} askWhen={side === 'watched'} onAdd={onAdd} />
                    ) : (
                        <SidePager
                            store={useWatchViewStore}
                            sides={SIDES}
                            pages={[
                                <ToWatchSide key="to_watch" items={items} onUpdate={onUpdate} />,
                                <WatchedSide key="watched" items={items} />,
                            ]}
                            padX={PAD_X}
                            topGap={PAD_TOP}
                        />
                    )}
                </Box>
            </PullToRefresh>
            {asking && (
                <RatePrompt
                    askKey={titleSlug(asking.title)}
                    title={asking.title.title}
                    onClose={closeAsking}
                    onRate={onRate}
                    onUndo={onUndo}
                />
            )}
        </>
    )
}
