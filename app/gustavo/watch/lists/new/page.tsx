'use client'

import { Box } from '@mui/material'
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'next/navigation'

import { queryKeys } from '@/lib/query-keys'
import { ListForm } from 'components/watch/list-form'
import { useExitTo } from 'hooks/use-exit-to'

export default function NewWatchListPage() {
    const exitTo = useExitTo()
    const router = useRouter()
    const queryClient = useQueryClient()
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', width: '100%', maxWidth: 450 }}>
            <ListForm
                onCancel={() => exitTo('/gustavo/watch/lists')}
                onSaved={async (id) => {
                    await queryClient.refetchQueries({ queryKey: queryKeys.watch.data })
                    // Into the new list, ready to add to. Replaces the form, so
                    // back goes to Lists
                    router.replace(`/gustavo/watch/lists/${id}`)
                }}
            />
        </Box>
    )
}
