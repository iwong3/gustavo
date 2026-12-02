'use client'

import { Box, ButtonBase, Typography } from '@mui/material'
import { IconAlertTriangle, IconArrowBackUp, IconCheck, IconLock, IconReceipt } from '@tabler/icons-react'

import type { ReactNode } from 'react'

import { colors, pressRowSx, pressShadowSx, toneColors } from '@/lib/colors'

/** One person's own items in the summary bar. */
export type OwnSegment = { id: string; amount: number; color: string }

type Props =
    | {
          /** Even split: the row that turns custom amounts on. */
          state: 'even'
          onStart: () => void
      }
    | {
          /** Custom amounts can't be used here (non-USD for now). */
          state: 'unavailable'
      }
    | {
          state: 'custom'
          /** Own amounts, in row order (zeros left out). */
          segments: OwnSegment[]
          /** The expense's cost; NaN/0 while it's still blank. */
          cost: number
          /** Everyone in the split — the shared part divides by this. */
          splitCount: number
          format: (amount: number) => string
          onReset: () => void
      }

const cents = (n: number) => Math.round(n * 100)

/**
 * The bottom of the expense form's split card (custom split amounts, 00050).
 * Even split: one "Custom amounts" row — the form looks exactly as before
 * until it's tapped. Custom: a bar of each person's own items + the shared
 * part, what's left to share (or that it adds up / is over), and "Even
 * split" to go back. Mirrors lib/expense-shares: the leftover is shared by
 * everyone in the split.
 */
export function CustomSplitFooter(props: Props) {
    if (props.state === 'even') {
        return (
            <ButtonBase
                onClick={props.onStart}
                sx={{
                    ...pressRowSx,
                    width: '100%',
                    height: 46,
                    justifyContent: 'flex-start',
                    gap: 1,
                    paddingX: '10px',
                    boxShadow: `inset 0 1px 0 ${colors.primaryBlack}`,
                    fontFamily: 'inherit',
                    textAlign: 'left',
                }}>
                <IconReceipt size={18} stroke={2} color={colors.primaryBlack} style={{ flexShrink: 0 }} />
                <Typography noWrap sx={{ fontSize: 13, fontWeight: 700, color: colors.primaryBlack }}>
                    Custom amounts
                    <Box component="span" sx={{ fontWeight: 400, color: colors.primaryBrown }}>
                        {' · when people had different things'}
                    </Box>
                </Typography>
            </ButtonBase>
        )
    }

    if (props.state === 'unavailable') {
        return (
            <Box
                aria-disabled
                sx={{
                    height: 46,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1,
                    paddingX: '10px',
                    boxShadow: `inset 0 1px 0 ${colors.primaryBlack}`,
                    color: 'text.secondary',
                }}>
                <IconReceipt size={18} stroke={2} style={{ flexShrink: 0 }} />
                <Typography noWrap sx={{ fontSize: 13, fontWeight: 700, color: 'inherit', minWidth: 0 }}>
                    Custom amounts
                    <Box component="span" sx={{ fontWeight: 400 }}>
                        {' · USD expenses only, for now'}
                    </Box>
                </Typography>
                <IconLock size={16} stroke={2} style={{ marginLeft: 'auto', flexShrink: 0 }} />
            </Box>
        )
    }

    const { segments, cost, splitCount, format, onReset } = props
    const ownTotal = segments.reduce((sum, s) => sum + s.amount, 0)
    const hasCost = Number.isFinite(cost) && cost > 0
    const over = hasCost && cents(ownTotal) > cents(cost)
    const exact = hasCost && cents(ownTotal) === cents(cost)
    const shared = hasCost ? Math.max(0, cost - ownTotal) : 0
    // The bar spans the cost (or the own items, when they're over it)
    const barTotal = Math.max(hasCost ? cost : 0, ownTotal)

    let headline: ReactNode
    if (!hasCost) {
        headline = `Own items ${format(ownTotal)}`
    } else if (over) {
        headline = (
            <Box component="span" sx={{ color: toneColors.negative, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <IconAlertTriangle size={15} stroke={2} />
                {`${format(ownTotal - cost)} over the cost`}
            </Box>
        )
    } else if (exact) {
        headline = (
            <Box component="span" sx={{ color: toneColors.positive, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <IconCheck size={15} stroke={3} />
                {`Adds up to ${format(cost)}`}
            </Box>
        )
    } else {
        headline = (
            <>
                {`Shared ${format(shared)}`}
                {splitCount > 1 && (
                    <Box component="span" sx={{ fontWeight: 400 }}>
                        {` ÷ ${splitCount} = ${format(shared / splitCount)} each`}
                    </Box>
                )}
            </>
        )
    }
    const detail = !hasCost
        ? 'Enter the cost to see what’s shared'
        : exact
          ? 'Nothing shared'
          : `Own items ${format(ownTotal)} of ${format(cost)}`

    return (
        <Box
            sx={{
                padding: '10px 10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                boxShadow: `inset 0 1px 0 ${colors.primaryBlack}`,
            }}>
            {barTotal > 0 && (
                <Box
                    aria-hidden
                    sx={{
                        display: 'flex',
                        height: 10,
                        border: `1px solid ${over ? toneColors.negative : colors.primaryBlack}`,
                        borderRadius: '3px',
                        overflow: 'hidden',
                        backgroundColor: colors.primaryWhite,
                    }}>
                    {segments.map((s) => (
                        <Box
                            key={s.id}
                            sx={{
                                width: `${(s.amount / barTotal) * 100}%`,
                                backgroundColor: s.color,
                                borderRight: `1px solid ${colors.primaryBlack}`,
                                transition: 'width 0.2s',
                            }}
                        />
                    ))}
                    {shared > 0 && (
                        <Box
                            sx={{
                                flex: 1,
                                background: `repeating-linear-gradient(135deg, ${colors.primaryYellow} 0 3px, ${colors.primaryWhite} 3px 6px)`,
                            }}
                        />
                    )}
                </Box>
            )}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography
                        role={over ? 'alert' : undefined}
                        sx={{ fontSize: 13, fontWeight: 700, color: colors.primaryBlack, lineHeight: 1.3 }}>
                        {headline}
                    </Typography>
                    <Typography sx={{ fontSize: 12, color: colors.primaryBrown, lineHeight: 1.3 }}>
                        {detail}
                    </Typography>
                </Box>
                <ButtonBase
                    onClick={onReset}
                    sx={{
                        ...pressShadowSx,
                        flexShrink: 0,
                        height: 34,
                        gap: 0.5,
                        paddingX: 1.25,
                        border: `1px solid ${colors.primaryBlack}`,
                        borderRadius: '4px',
                        boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
                        backgroundColor: colors.primaryWhite,
                        fontFamily: 'inherit',
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: colors.primaryBlack,
                    }}>
                    <IconArrowBackUp size={15} stroke={2} />
                    Even split
                </ButtonBase>
            </Box>
        </Box>
    )
}
