'use client'

import { Box, Typography } from '@mui/material'
import { IconAlertTriangle } from '@tabler/icons-react'

import { cardSx, colors, toneColors } from '@/lib/colors'
import type { CashPot } from '@/lib/spend'
import type { UserSummary } from '@/lib/types'
import { FormattedMoney } from 'utils/currency'

/** One sentence per overspent pot: who, how much more than exchanged, and
 *  what the totals count instead. Exported for the gallery. */
export function cashWarningText(pot: CashPot, name: string): string {
    const money = FormattedMoney(pot.currency, 0)
    if (pot.cash <= 0) {
        return `${name} logged ${money.format(pot.spentLocal)} with no ${pot.currency} exchange — it isn't counted until one is logged`
    }
    return `${name} logged ${money.format(pot.overageLocal)} more than they exchanged — totals count the ${money.format(pot.cash)} exchanged`
}

/**
 * Spending-page warning: someone's logged local-currency spend is more than
 * the cash they exchanged, so their spend is capped at what was exchanged
 * (lib/spend.ts computeSpendAttribution). Trip-wide — group totals are
 * affected whoever is selected. Renders nothing when every pot balances.
 */
export function CashWarnings({ pots, participants }: { pots: CashPot[]; participants: UserSummary[] }) {
    const over = pots.filter((p) => p.overageLocal > 0)
    if (over.length === 0) return null
    const nameOf = (id: number) =>
        participants.find((p) => String(p.id) === String(id))?.firstName ?? 'Someone'
    return (
        <Box
            sx={{
                ...cardSx,
                display: 'flex',
                flexDirection: 'column',
                gap: 0.75,
                paddingX: 1.5,
                paddingY: 1.25,
                backgroundColor: toneColors.negativeBg,
            }}>
            {over.map((pot) => (
                <Box key={`${String(pot.payerId)}|${pot.currency}`} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                    <IconAlertTriangle size={16} color={toneColors.negative} style={{ flexShrink: 0, marginTop: 1 }} />
                    <Typography sx={{ fontSize: 12.5, lineHeight: 1.4, color: colors.primaryBlack }}>
                        {cashWarningText(pot, nameOf(pot.payerId))}
                    </Typography>
                </Box>
            ))}
        </Box>
    )
}
