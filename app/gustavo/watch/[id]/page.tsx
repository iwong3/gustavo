'use client'

import { Box } from '@mui/material'
import { IconDeviceTv, IconMovie, IconTrash } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { useState } from 'react'

import { colors, pressIconSx, watchColors } from '@/lib/colors'
import { queryKeys, staleTimes } from '@/lib/query-keys'
import type { WatchItem, WatchState } from '@/lib/watch/types'
import { ConfirmDeleteDialog } from 'components/confirm-delete-dialog'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { TitleDetailSkeleton } from 'components/skeleton/watch-skeletons'
import { TitleDetail } from 'components/watch/title-detail'
import { plainButtonSx } from 'components/watch/watch-bits'
import { useExitTo } from 'hooks/use-exit-to'
import { NEW_STATE, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useCurrentUser } from 'hooks/useCurrentUser'
import { fetchTitle, NotFoundError } from 'utils/api'

/** One movie or show. The id is "movie-<tmdb id>" / "tv-<tmdb id>", so
 *  search results open here before they're saved. */
export default function TitlePage() {
    const { id: slug } = useParams<{ id: string }>()
    const exitTo = useExitTo()
    const { bySlug, isPending: listPending } = useWatchlist()
    const { save, update, remove } = useWatchActions()
    const me = useCurrentUser()
    const [confirming, setConfirming] = useState(false)

    const saved = bySlug.get(slug)
    // Asked for even when it's in the list: opening a title is what refreshes
    // old data, and a just-saved one has only the search result's basics
    const { data: fetched, error, refetch } = useQuery({
        queryKey: queryKeys.watch.title(slug),
        queryFn: () => fetchTitle(slug),
        staleTime: staleTimes.long,
    })
    const title = fetched ?? saved?.title

    const isMovie = slug.startsWith('movie-')
    const Icon = isMovie ? IconMovie : IconDeviceTv
    const header = (
        <HeaderTitle
            icon={<Icon size={18} stroke={2} color={colors.primaryBlack} />}
            title={isMovie ? 'Movie' : 'TV show'}
            color={watchColors.tint}
            right={
                saved && (
                    <Box
                        component="button"
                        type="button"
                        aria-label="Remove from your list"
                        onClick={() => setConfirming(true)}
                        sx={{ ...plainButtonSx, ...pressIconSx, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <IconTrash size={20} />
                    </Box>
                )
            }
        />
    )

    if (!title && error) {
        const gone = error instanceof NotFoundError
        return (
            <>
                {header}
                <GoneState
                    title={gone ? "This title doesn't exist" : "Couldn't load this title"}
                    action={{ label: 'Back to Watch', onClick: () => exitTo('/gustavo/watch') }}
                    secondaryAction={gone ? undefined : { label: 'Try again', onClick: () => refetch() }}
                />
            </>
        )
    }
    // Until the list is in, a saved title would show as not saved
    if (!title || listPending) return <>{header}<TitleDetailSkeleton /></>

    const item: WatchItem = saved
        ? { ...saved, title }
        : { ...NEW_STATE, id: '', createdAt: '', title }
    const onChange = (state: WatchState) => (saved ? update({ item: saved, state }) : save({ title, state }))

    return (
        <>
            {header}
            {/* Keyed: another title starts with its own season open */}
            <TitleDetail key={slug} item={item} saved={!!saved} me={me} onChange={onChange} />
            <ConfirmDeleteDialog
                open={confirming}
                title="Remove from your list?"
                confirmLabel="Remove"
                onClose={() => setConfirming(false)}
                onConfirm={() => {
                    setConfirming(false)
                    if (saved) remove(saved)
                    exitTo('/gustavo/watch')
                }}>
                <b>{title.title}</b> will be removed, along with your rating and progress.
            </ConfirmDeleteDialog>
        </>
    )
}
