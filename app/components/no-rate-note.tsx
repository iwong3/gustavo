import { Box, Typography } from '@mui/material'
import { IconAlertTriangle } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import { colors } from '@/lib/colors'

/** Foreign spending that counts as $0 because the trip has no currency
 *  exchange to value it with. Informational — never blocks. */
export function NoRateNote({ children }: { children: ReactNode }) {
    return (
        <Box
            role="status"
            sx={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 1,
                paddingX: '10px',
                paddingY: 1,
                backgroundColor: colors.primaryWhite,
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '4px',
            }}>
            <IconAlertTriangle
                size={16}
                color={colors.primaryRed}
                style={{ flexShrink: 0, marginTop: 1 }}
            />
            <Typography sx={{ fontSize: 12, lineHeight: 1.4, color: colors.primaryBlack, minWidth: 0 }}>
                {children}
            </Typography>
        </Box>
    )
}
