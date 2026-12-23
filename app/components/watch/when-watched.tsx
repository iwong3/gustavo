'use client'

/** "When did you watch it?" — the standard week strip, on today, and a confirm.
 *  "No date" confirms without one, for things you saw who knows when. */
import { Box } from '@mui/material'
import { IconCheck } from '@tabler/icons-react'
import { useState } from 'react'

import { colors, hardShadow, pressShadowSx } from '@/lib/colors'
import { FormDateField } from 'components/form-date-field'
import { useToday } from 'hooks/use-today'

import { plainButtonSx } from './watch-bits'

export const actionButtonSx = {
    ...plainButtonSx,
    ...hardShadow,
    ...pressShadowSx,
    flex: 1,
    height: 44,
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 0.75,
    borderRadius: '4px',
    fontSize: 14,
    fontWeight: 700,
    backgroundColor: colors.primaryWhite,
} as const

export function WhenWatched({ start, onConfirm, onCancel }: {
    /** Already watched on another list: that date, not today. */
    start?: string | null
    /** Null = watched, but no date. */
    onConfirm: (date: string | null) => void
    onCancel: () => void
}) {
    const today = useToday()
    // Null = still today, even if midnight passes while it's open
    const [picked, setPicked] = useState<string | null>(start ?? null)
    const date = picked ?? today
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <FormDateField label="Watched" value={date} max={today} onChange={(d) => d && setPicked(d)} />
            <Box sx={{ display: 'flex', gap: 1.25 }}>
                <Box component="button" type="button" onClick={onCancel} sx={actionButtonSx}>
                    Cancel
                </Box>
                <Box
                    component="button"
                    type="button"
                    aria-label="Mark watched with no date"
                    onClick={() => onConfirm(null)}
                    sx={actionButtonSx}>
                    No date
                </Box>
                <Box
                    component="button"
                    type="button"
                    onClick={() => onConfirm(date)}
                    sx={{ ...actionButtonSx, flex: 2, backgroundColor: colors.primaryYellow }}>
                    <IconCheck size={17} stroke={2.4} />
                    Mark watched
                </Box>
            </Box>
        </Box>
    )
}
