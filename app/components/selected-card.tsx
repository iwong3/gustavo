'use client'

import { Box } from '@mui/material'
import { IconSearch, IconX } from '@tabler/icons-react'

import { colors } from '@/lib/colors'

// ── Shared "selected items" card (Countries / Locations / Participants) ──────
// One bordered card whose FIRST row is the search / add control (like the
// "Everyone" row on the expense Split-between card), followed by one row per
// selected item.

export const selectedCardSx = {
    backgroundColor: colors.primaryWhite,
    border: `1px solid ${colors.primaryBlack}`,
    borderRadius: '4px',
    boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
} as const

// Flush styling for the input that acts as the card's top row — no border or
// shadow of its own (the card provides them), row-height padding, a gap for
// the leading icon.
export const topRowInputSx = {
    '& .MuiOutlinedInput-root': {
        minHeight: 44,
        // A touch more left inset than the item rows' content so the leading
        // search icon doesn't read as cramped against the card edge.
        padding: '0 14px',
        gap: '10px',
        boxShadow: 'none',
        backgroundColor: 'transparent',
    },
    '& .MuiOutlinedInput-root.Mui-focused': { boxShadow: 'none' },
    '& .MuiOutlinedInput-notchedOutline': { border: 'none' },
    '& .MuiOutlinedInput-input': { padding: '0 !important' },
    '& .MuiAutocomplete-input': { padding: '0 !important' },
} as const

// Divider between the top (search) row and the item rows — only when there
// are items below it.
export const topRowDivider = (hasItems: boolean) =>
    ({
        borderBottom: hasItems
            ? `1px solid ${colors.primaryBlack}`
            : 'none',
    }) as const

// One selected-item row (country / location / participant).
export const selectedRowSx = (isLast: boolean) =>
    ({
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        minHeight: 44,
        // Content lines up under the search icon (14px); the right pad is
        // smaller because the ✕ tap box carries its own inner whitespace.
        paddingLeft: '14px',
        paddingRight: '8px',
        paddingY: 0.5,
        borderBottom: isLast
            ? 'none'
            : `1px solid ${colors.primaryBlack}15`,
    }) as const

// Count shown on the right of a field's label row.
export const fieldCountSx = {
    fontSize: 12,
    fontWeight: 600,
    color: colors.primaryBlack,
    lineHeight: 1,
} as const

// Leading search icon for the search rows.
export const searchAdornment = (
    <Box
        component="span"
        sx={{
            display: 'flex',
            alignItems: 'center',
            flexShrink: 0,
            color: colors.primaryBlack,
            opacity: 0.45,
        }}>
        <IconSearch size={16} />
    </Box>
)

// Small ✕ that removes a row — used across all three cards.
export function RowRemove({
    onClick,
    label,
}: {
    onClick: () => void
    label: string
}) {
    return (
        <Box
            onClick={onClick}
            role="button"
            aria-label={label}
            sx={{
                'display': 'flex',
                'alignItems': 'center',
                'justifyContent': 'center',
                'flexShrink': 0,
                'width': 26,
                'height': 26,
                'borderRadius': '6px',
                'cursor': 'pointer',
                'color': colors.primaryBlack,
                'opacity': 0.4,
                '&:hover': { opacity: 1, color: colors.primaryRed },
                '&:active': { transform: 'scale(0.9)' },
                'transition': 'transform 0.1s',
            }}>
            <IconX size={15} />
        </Box>
    )
}
