'use client'

import { Box } from '@mui/material'
import { IconDeviceTv, IconMovie, IconTrash } from '@tabler/icons-react'
import { useParams, useSearchParams } from 'next/navigation'
import { useMemo, useRef, useState } from 'react'

import { pressIconSx, watchColors } from '@/lib/colors'
import { canEditTitles, listName, sameState, sharedWith } from '@/lib/watch/data'
import { withStatus } from '@/lib/watch/progress'
import type { WatchEntry, WatchItem, WatchList, WatchState } from '@/lib/watch/types'
import { ConfirmDeleteDialog } from 'components/confirm-delete-dialog'
import { GoneState } from 'components/gone-state'
import { HeaderTitle } from 'components/header-title'
import { signTitle } from 'components/watch/sign-title'
import { TitleDetailSkeleton } from 'components/skeleton/watch-skeletons'
import { TitleDetail } from 'components/watch/title-detail'
import { showToast } from 'components/toast-store'
import { listTintSx, plainButtonSx } from 'components/watch/watch-bits'
import { useExitTo } from 'hooks/use-exit-to'
import { NEW_STATE, useFreshTitle, useWatchActions, useWatchlist } from 'hooks/use-watchlist'
import { useCurrentUser } from 'hooks/useCurrentUser'
import { NotFoundError } from 'utils/api'

/** One movie or show, as it is on the list it was opened from (?list=; none =
 *  the list Watch opens on). The id is "movie-<tmdb id>" / "tv-<tmdb id>", so
 *  search results open here before they're saved. */
export default function TitlePage() {
    const { id: slug } = useParams<{ id: string }>()
    const exitTo = useExitTo()
    const fromList = useSearchParams().get('list')
    const backUrl = fromList ? `/gustavo/watch/lists/${fromList}` : '/gustavo/watch'
    const watch = useWatchlist(fromList)
    // A list that's gone: the title can still be shown, as on your own
    const own = useWatchlist()
    const { list, bySlug, lists, yours } = watch.list ? watch : own
    const listPending = watch.isPending
    const { save, update, remove, rate } = useWatchActions()
    const me = useCurrentUser()
    const [confirming, setConfirming] = useState(false)
    // How your lists had it before it was marked watched here, for taking that back
    const beforeWatched = useRef<{ slug: string; entries: WatchEntry[] } | null>(null)

    const canEdit = canEditTitles(list?.role ?? null)
    const people = useMemo(() => (list?.participants ?? []).filter((p) => p.id !== watch.data?.userId), [list, watch.data])
    // Worth showing when there's a choice, or this list isn't yours to add to
    const editable = useMemo(() => lists.filter((l) => canEditTitles(l.role)), [lists])
    const addTo = editable.length > 1 || !canEdit ? editable : []

    const saved = bySlug.get(slug)
    // Shows what the list has until this is in
    const { data: fetched, error, refetch } = useFreshTitle(slug)
    const title = fetched ?? saved?.title

    const isMovie = slug.startsWith('movie-')
    const Icon = isMovie ? IconMovie : IconDeviceTv
    const header = (
        <HeaderTitle
            icon={<Icon size={18} stroke={2} color={watchColors.signName} />}
            title={isMovie ? 'Movie' : 'TV show'}
            look={signTitle(list?.color)}
            right={
                saved && canEdit && (
                    <Box
                        component="button"
                        type="button"
                        aria-label="Remove from this list"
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
                    action={{ label: 'Back to Watch', onClick: () => exitTo(backUrl) }}
                    secondaryAction={gone ? undefined : { label: 'Try again', onClick: () => refetch() }}
                />
            </>
        )
    }
    // Until the list is in, a saved title would show as not saved
    if (!title || listPending) return <>{header}<TitleDetailSkeleton /></>

    const item: WatchItem = saved
        ? { ...saved, title }
        : { ...NEW_STATE, id: '', listId: list?.id ?? '', slug, createdAt: '', title, rating: null, ratings: [] }
    const put = (state: WatchState) => {
        if (saved) update({ entry: saved, state })
        else if (list) save({ listId: list.id, title, state })
    }
    const entries = yours.get(slug) ?? []
    const onChange = (state: WatchState) => {
        // A new date is still the same marking; anything else starts over
        if (state.status !== 'watched') beforeWatched.current = null
        else if (item.status !== 'watched') beforeWatched.current = { slug, entries }
        put(state)
    }
    // Marked just now, watched has reached your other lists too: each goes back
    // to how it was. From before, only this list changes.
    const onUnwatch = () => {
        if (!saved) return
        const before = beforeWatched.current?.slug === slug ? beforeWatched.current.entries : null
        beforeWatched.current = null
        const { status, watchedOn, progress } = saved
        if (!before) update({ entry: saved, state: withStatus(item, 'to_watch', null) })
        for (const now of before ? entries.filter((e) => editable.some((l) => l.id === e.listId)) : []) {
            const old = before?.find((e) => e.listId === now.listId)
            if (!old && now.listId === saved.listId) remove(now)
            else if (old && !sameState(old, now)) {
                update({ entry: now, state: { status: old.status, watchedOn: old.watchedOn, progress: old.progress }, onlyHere: true })
            }
        }
        // Saving puts it (back) on the list, whichever way it went
        showToast('Marked not watched', 'success', {
            label: 'Undo',
            onClick: () => save({ listId: saved.listId, title, state: { status, watchedOn, progress } }),
        })
    }
    // Seen it on a list of yours? Then it's watched on the next one too
    const seen = entries.find((e) => e.status === 'watched')
    const onAddTo = (to: WatchList) =>
        save({
            listId: to.id,
            title,
            state: seen ? { status: 'watched', watchedOn: seen.watchedOn, progress: seen.progress } : NEW_STATE,
        })

    // From its button it stays on the page, so Undo is enough
    const onRemove = (from: WatchList | null = list ?? null) => {
        const entry = entries.find((e) => e.listId === from?.id)
        if (!from || !entry) return
        remove(entry)
        const { status, watchedOn, progress } = entry
        showToast(`Removed from ${listName(from)}`, 'success', {
            label: 'Undo',
            onClick: () => save({ listId: from.id, title, state: { status, watchedOn, progress } }),
        })
    }

    return (
        <>
            {header}
            {/* Keyed: another title starts with its own season open */}
            <Box sx={{ ...listTintSx(list?.color), display: 'contents' }}>
                <TitleDetail
                    key={slug}
                    item={item}
                    saved={!!saved}
                    me={me}
                    people={people}
                    canEdit={canEdit}
                    isMember={!!list?.role}
                    addTo={addTo}
                    entries={entries}
                    onList={!list ? 'Watchlist' : sharedWith(list).length ? list.name : listName(list)}
                    onChange={onChange}
                    onUnwatch={onUnwatch}
                    onRemove={onRemove}
                    onRate={(rating) => rate({ title, rating })}
                    onAddTo={onAddTo}
                />
            </Box>
            <ConfirmDeleteDialog
                open={confirming}
                title={`Remove from ${list ? listName(list) : 'this list'}?`}
                confirmLabel="Remove"
                onClose={() => setConfirming(false)}
                onConfirm={() => {
                    setConfirming(false)
                    if (saved) remove(saved)
                    exitTo(backUrl)
                }}>
                <b>{title.title}</b> will be removed
                {people.length > 0 ? ' for everyone on this list' : ''}. Your rating is kept.
            </ConfirmDeleteDialog>
        </>
    )
}
