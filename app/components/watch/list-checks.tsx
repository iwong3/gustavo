'use client'

/** Which lists a title is on: a checkbox for each, saved as it's tapped. */
import { Box } from '@mui/material'

import { pressRowSx } from '@/lib/colors'
import { listName } from '@/lib/watch/data'
import type { WatchEntry, WatchList } from '@/lib/watch/types'

import { CheckBox, plainButtonSx } from './watch-bits'

export function ListChecks({ lists, entries, onToggle }: {
    lists: WatchList[]
    /** Where the title is on your lists. */
    entries: WatchEntry[]
    onToggle: (list: WatchList, on: boolean) => void
}) {
    return lists.map((l, i) => {
        const on = entries.some((e) => e.listId === l.id)
        return (
            <Box
                key={l.id}
                component="button"
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => onToggle(l, !on)}
                sx={{
                    ...plainButtonSx,
                    ...pressRowSx,
                    width: '100%',
                    minHeight: 48,
                    boxSizing: 'border-box',
                    padding: '6px 11px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.25,
                    borderTop: i ? '1px solid' : 'none',
                    borderColor: 'divider',
                    textAlign: 'left',
                }}>
                <CheckBox state={on ? 'on' : 'off'} />
                <Box sx={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700, overflowWrap: 'anywhere' }}>{listName(l)}</Box>
            </Box>
        )
    })
}
