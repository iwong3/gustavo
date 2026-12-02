'use client'

import { Box, ButtonBase, Typography } from '@mui/material'
import { IconAlertTriangle, IconArrowBackUp, IconCheck } from '@tabler/icons-react'
import type { ReactNode } from 'react'

import { colors, pressShadowSx, toneColors } from '@/lib/colors'
import type { CustomLeftover } from '@/lib/expense-shares'
import { SlidingToggle } from 'components/sliding-toggle'

/** One person's typed amount in the summary bar. */
export type OwnSegment = { id: string; amount: number; color: string }

type Props = {
    /** Typed amounts, in row order (zeros left out). */
    segments: OwnSegment[]
    /** The expense's cost; NaN/0 while it's still blank. */
    cost: number
    /** Everyone in the split. */
    splitCount: number
    /** Who takes the leftover: the people left blank, or everyone. */
    leftoverTo: CustomLeftover
    onLeftoverToChange: (next: CustomLeftover) => void
    /** First names of the people without an amount (who take the rest). */
    blankNames: string[]
    format: (amount: number) => string
    onReset: () => void
}

const cents = (n: number) => Math.round(n * 100)

const LEFTOVER_OPTIONS = [
    { value: 'rest', label: 'The rest' },
    { value: 'everyone', label: 'Everyone' },
]

/**
 * The bottom of the expense form's split card once someone has a typed
 * amount (custom split, 00050/00051). Who takes the leftover — the people
 * left blank, or everyone on top of their amounts — then a bar of the typed
 * amounts + the leftover, what's left (or that it adds up / is off), and
 * "Even split" to clear the amounts. Mirrors lib/expense-shares splitParts.
 */
export function CustomSplitFooter({
    segments,
    cost,
    splitCount,
    leftoverTo,
    onLeftoverToChange,
    blankNames,
    format,
    onReset,
}: Props) {
    const typedTotal = segments.reduce((sum, s) => sum + s.amount, 0)
    const hasCost = Number.isFinite(cost) && cost > 0
    const over = hasCost && cents(typedTotal) > cents(cost)
    const exact = hasCost && cents(typedTotal) === cents(cost)
    const leftover = hasCost ? Math.max(0, cost - typedTotal) : 0
    // 'rest' with nobody left blank: the amounts must add up on their own
    const nobodyBlank = leftoverTo === 'rest' && blankNames.length === 0
    const short = hasCost && nobodyBlank && !exact && !over
    const takers = leftoverTo === 'rest' ? blankNames.length : splitCount
    const barTotal = Math.max(hasCost ? cost : 0, typedTotal)

    let headline: ReactNode
    if (!hasCost) {
        headline = `Set amounts ${format(typedTotal)}`
    } else if (over || short) {
        headline = (
            <Box component="span" sx={{ color: toneColors.negative, display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <IconAlertTriangle size={15} stroke={2} />
                {over
                    ? `${format(typedTotal - cost)} over the cost`
                    : `${format(cost - typedTotal)} short of the cost`}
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
                {`${leftoverTo === 'rest' ? 'Rest' : 'Shared'} ${format(leftover)}`}
                <Box component="span" sx={{ fontWeight: 400 }}>
                    {leftoverTo === 'rest' && takers === 1
                        ? ` → ${blankNames[0]}`
                        : takers > 1
                          ? ` ÷ ${takers} = ${format(leftover / takers)} each`
                          : ''}
                </Box>
            </>
        )
    }
    const detail = !hasCost
        ? 'Enter the cost to see what’s left'
        : short
          ? 'Leave someone blank to take the rest'
          : exact
            ? 'Nothing left over'
            : `Set amounts ${format(typedTotal)} of ${format(cost)}`

    return (
        <Box
            sx={{
                padding: '10px 10px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 1,
                boxShadow: `inset 0 1px 0 ${colors.primaryBlack}`,
            }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: colors.primaryBrown, flexShrink: 0 }}>
                    Leftover goes to
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <SlidingToggle
                        value={leftoverTo}
                        options={LEFTOVER_OPTIONS}
                        onChange={(v) => onLeftoverToChange(v as CustomLeftover)}
                        fontSize={12.5}
                        paddingY={0.5}
                    />
                </Box>
            </Box>
            {barTotal > 0 && (
                <Box
                    aria-hidden
                    sx={{
                        display: 'flex',
                        height: 10,
                        border: `1px solid ${over || short ? toneColors.negative : colors.primaryBlack}`,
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
                    {leftover > 0 && !short && (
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
                        role={over || short ? 'alert' : undefined}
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
