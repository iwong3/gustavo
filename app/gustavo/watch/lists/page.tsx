'use client'

import { Box } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect } from 'react'

import { queryKeys } from '@/lib/query-keys'
import { groupLists, listName } from '@/lib/watch/data'
import type { WatchList } from '@/lib/watch/types'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { PullToRefresh } from 'components/pull-to-refresh'
import { WatchListsSkeleton } from 'components/skeleton/watch-skeletons'
import { showToast } from 'components/toast-store'
import { ListCard } from 'components/watch/list-card'
import { signTitle } from 'components/watch/sign-title'
import { SectionHead } from 'components/watch/watch-bits'
import { usePressPrefetch } from 'hooks/use-press-prefetch'
import { useItemsByList, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useRegisterFab } from 'providers/fab-provider'

const NEW_URL = '/gustavo/watch/lists/new'
const listUrl = (id: string) => `/gustavo/watch/lists/${id}`

/** Every list you can see: yours, then other people's. */
export default function WatchListsPage() {
    const router = useRouter()
    const queryClient = useQueryClient()
    const { data, home, isError, refetch } = useWatchlist()
    const items = useItemsByList()
    const { pin } = useWatchActions()

    useEffect(() => router.prefetch(NEW_URL), [router])
    useRegisterFab(useCallback(() => router.push(NEW_URL), [router]))
    const onPointerDown = usePressPrefetch(home && listUrl(home.id))
    const onRefresh = useCallback(
        () => queryClient.invalidateQueries({ queryKey: queryKeys.watch.data }),
        [queryClient]
    )
    // Tapping the pinned one goes back to your own Watchlist
    const onPin = (list: WatchList) => {
        const own = data?.lists.find((l) => l.isBuiltin && l.role === 'owner')
        const next = list.id === home?.id ? own : list
        if (!next || next.id === home?.id) return
        pin(next.id === own?.id ? null : next.id)
        showToast(`Watch now opens on ${listName(next)}`, 'success')
    }

    const header = <HeaderTitle title="Lists" look={signTitle()} />
    if (!data) {
        return (
            <>
                {header}
                {isError ? (
                    <GoneState title="Couldn't load your lists" action={{ label: 'Try again', onClick: () => refetch() }} />
                ) : (
                    <WatchListsSkeleton />
                )}
            </>
        )
    }

    const { yours, others } = groupLists(data)
    const section = (title: string, lists: WatchList[]) =>
        lists.length > 0 && (
            <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                <SectionHead title={title} right={`${lists.length} list${lists.length === 1 ? '' : 's'}`} />
                {lists.map((l) => (
                    <ListCard
                        key={l.id}
                        list={l}
                        items={items.get(l.id) ?? []}
                        href={listUrl(l.id)}
                        pinned={l.id === home?.id}
                        onPin={() => onPin(l)}
                    />
                ))}
            </Box>
        )
    return (
        <>
            {header}
            <PullToRefresh onRefresh={onRefresh} sx={{ minHeight: '100%', width: '100%' }}>
                <Box
                    onPointerDown={onPointerDown}
                    sx={{ width: '100%', boxSizing: 'border-box', padding: 2, display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {section('Your lists', yours)}
                    {section("Other people's", others)}
                </Box>
            </PullToRefresh>
        </>
    )
}
