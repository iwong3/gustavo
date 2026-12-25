'use client'

import { Box, Button } from '@mui/material'
import { IconTrash } from '@tabler/icons-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'next/navigation'
import { useState } from 'react'

import { colors, toneColors } from '@/lib/colors'
import { secondaryButtonSx } from '@/lib/form-styles'
import { queryKeys } from '@/lib/query-keys'
import { canDeleteList, canManageList } from '@/lib/watch/data'
import { ConfirmDeleteDialog } from 'components/confirm-delete-dialog'
import { GoneState } from 'components/gone-state'
import { FormSkeleton } from 'components/skeleton/form-skeleton'
import { ListForm } from 'components/watch/list-form'
import { playbillSx } from 'components/watch/watch-bits'
import { useExitTo } from 'hooks/use-exit-to'
import { useWatchlist } from 'hooks/use-watchlist'
import { deleteWatchList } from 'utils/api'

const LISTS_URL = '/gustavo/watch/lists'

export default function EditWatchListPage() {
    const { listId } = useParams<{ listId: string }>()
    const exitTo = useExitTo()
    const queryClient = useQueryClient()
    const { list, isPending } = useWatchlist(listId)
    const [confirming, setConfirming] = useState(false)
    const leave = async () => {
        await queryClient.refetchQueries({ queryKey: queryKeys.watch.data })
        exitTo(LISTS_URL)
    }
    const deletion = useMutation({ mutationFn: () => deleteWatchList(listId), onSuccess: leave })

    if (isPending) return <Box sx={playbillSx}><FormSkeleton fields={['field', { block: 132 }, 'field', { block: 120 }]} /></Box>
    // While leaving after a delete, the list is already gone
    if (deletion.isSuccess || (deletion.isPending && !list)) return null
    if (!list || !canManageList(list.role)) {
        return (
            <GoneState
                title={list ? "You can't edit this list" : "This list isn't here any more"}
                action={{ label: 'Back to lists', onClick: () => exitTo(LISTS_URL) }}
            />
        )
    }
    return (
        <Box sx={playbillSx}>
            <ListForm
                key={list.id}
                list={list}
                onCancel={() => exitTo(LISTS_URL)}
                onSaved={leave}
                footer={
                    canDeleteList(list) && (
                        <Box sx={{ borderTop: `1px solid ${colors.primaryBlack}20`, marginTop: 1, paddingTop: 3, paddingBottom: 1 }}>
                            <Button
                                fullWidth
                                onClick={() => setConfirming(true)}
                                startIcon={<IconTrash size={18} stroke={2} />}
                                sx={{
                                    ...secondaryButtonSx,
                                    'height': 40,
                                    'fontSize': 14,
                                    'fontWeight': 700,
                                    'color': colors.primaryRed,
                                    'backgroundColor': toneColors.negativeBg,
                                    '&:hover': { backgroundColor: toneColors.negativeBg },
                                }}>
                                Delete list
                            </Button>
                        </Box>
                    )
                }
            />
            <ConfirmDeleteDialog
                open={confirming}
                title="Delete list?"
                busy={deletion.isPending}
                error={deletion.error?.message}
                onClose={() => {
                    setConfirming(false)
                    deletion.reset()
                }}
                onConfirm={() => deletion.mutate()}>
                <b>{list.name}</b> will be deleted{list.participants.length > 1 ? ' for everyone on it' : ''}. Ratings
                are kept.
            </ConfirmDeleteDialog>
        </Box>
    )
}
