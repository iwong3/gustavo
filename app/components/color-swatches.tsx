'use client'

import { Box } from '@mui/material'
import { IconCheck } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import { colors, pressIconSx } from '@/lib/colors'
import { getContrastText } from 'utils/icons'

export const swatchSx = {
    aspectRatio: '1',
    borderRadius: '50%',
    border: `1px solid ${colors.primaryBlack}`,
    boxShadow: `1.5px 1.5px 0 ${colors.primaryBlack}`,
    padding: 0,
    cursor: 'pointer',
    display: 'grid',
    placeItems: 'center',
    ...pressIconSx,
} as const

/** Rows of six round colours, one tap each, the chosen one checked.
 *  `children` = more circles at the end (a custom one). */
export function ColorSwatches({ options, value, onChange, children }: {
    options: readonly { name: string; hex: string }[]
    value: string
    onChange: (hex: string) => void
    children?: ReactNode
}) {
    return (
        <Box role="group" aria-label="Color" sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 1.25, paddingTop: 0.5 }}>
            {options.map(({ name, hex }) => {
                const on = value.toLowerCase() === hex
                return (
                    <Box
                        key={hex}
                        component="button"
                        type="button"
                        aria-label={name}
                        aria-pressed={on}
                        onClick={() => onChange(hex)}
                        sx={{ ...swatchSx, backgroundColor: hex }}>
                        {on && <IconCheck size={20} stroke={3} color={getContrastText(hex)} />}
                    </Box>
                )
            })}
            {children}
        </Box>
    )
}
