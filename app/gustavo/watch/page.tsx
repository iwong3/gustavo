'use client'

import { Box } from '@mui/material'
import { IconDeviceTv } from '@tabler/icons-react'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'

import { colors, watchColors } from '@/lib/colors'
import { queryKeys } from '@/lib/query-keys'
import { titleSlug } from '@/lib/watch/state'
import type { WatchItem, WatchRating, WatchState } from '@/lib/watch/types'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { PullToRefresh } from 'components/pull-to-refresh'
import SidePager from 'components/side-pager/side-pager'
import { WatchListSkeleton } from 'components/skeleton/watch-skeletons'
import { RatePrompt } from 'components/watch/rate-prompt'
import { ToWatchSide } from 'components/watch/to-watch-side'
import { useWatchViewStore, type WatchSide } from 'components/watch/watch-view-store'
import { WatchedSide } from 'components/watch/watched-side'
import { useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useRegisterFab } from 'providers/fab-provider'

const SIDES = ['to_watch', 'watched'] as const satisfies readonly [WatchSide, WatchSide]
const PAD_X = 2
const PAD_TOP = 16

/**
 * Watch: your movies and shows. Two sides, as on Home — To watch and Watched —
 * that you swipe between or switch with the header's rail (WatchSideRail).
 * The + opens search. See .claude/docs/watch.md.
 */
export default function WatchPage() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { items, isPending, isError, refetch } = useWatchlist()
    const { update } = useWatchActions()
    const asking = useWatchViewStore((s) => s.asking)
    const setAsking = useWatchViewStore((s) => s.setAsking)

    const openSearch = useCallback(() => {
        useWatchViewStore.getState().setSearch('')
        router.push('/gustavo/watch/new')
    }, [router])
    // The rating bar takes the FAB's corner while it's up
    useRegisterFab(asking ? null : openSearch)
    useEffect(() => {
        router.prefetch('/gustavo/watch/new')
        // Leaving the page is an answer too
        return () => setAsking(null)
    }, [router, setAsking])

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
        if (asked) {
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
                <Box sx={{ width: '100%', boxSizing: 'border-box', paddingX: PAD_X, paddingTop: `${PAD_TOP}px`, paddingBottom: 2 }}>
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
