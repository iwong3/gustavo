'use client'

import { Box, ButtonBase, Menu, MenuItem, Typography } from '@mui/material'
import { IconArrowBackUp, IconCheck, IconChevronDown } from '@tabler/icons-react'
import { useState, type ReactNode } from 'react'

import { colors, pressIconSx, pressTextSx, toneColors } from '@/lib/colors'
import type { CustomLeftover } from '@/lib/expense-shares'
import { selectMenuProps } from '@/lib/form-styles'

type Props = {
    /** Sum of the typed amounts. */
    typedTotal: number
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

/** "Ivan", "Ivan & Jenny", "3 people" — who's left blank, briefly. */
export function blankLabel(names: string[]): string {
    if (names.length === 0) return 'nobody'
    if (names.length === 1) return names[0]
    if (names.length === 2) return `${names[0]} & ${names[1]}`
    return `${names.length} people`
}

/**
 * The bottom of the expense form's split card once someone has a typed
 * amount (custom split, 00050/00051) — always ONE quiet row:
 *
 *   $467.63 left · split between Ivan ⌄      ↺
 *
 * The underlined name picks who takes the leftover (a two-item menu: the
 * people left blank, or everyone on top of their amounts); ↺ clears the
 * amounts. Adds up / over the cost / no cost yet reuse the same row. With
 * the leftover going to the blank people and nobody blank, it reads
 * "split between nobody" in red — and the menu's "everyone" fixes it.
 * Mirrors lib/expense-shares splitParts.
 */
export function CustomSplitFooter({
    typedTotal,
    cost,
    splitCount,
    leftoverTo,
    onLeftoverToChange,
    blankNames,
    format,
    onReset,
}: Props) {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)
    const hasCost = Number.isFinite(cost) && cost > 0
    const over = hasCost && cents(typedTotal) > cents(cost)
    const exact = hasCost && cents(typedTotal) === cents(cost)
    const leftover = hasCost ? Math.max(0, cost - typedTotal) : 0
    const nobody = leftoverTo === 'rest' && blankNames.length === 0
    const bad = over || (hasCost && !exact && nobody)
    const everyoneLabel = splitCount === 2 ? 'both' : `all ${splitCount}`
    const who = leftoverTo === 'everyone' ? everyoneLabel : blankLabel(blankNames)

    let sentence: ReactNode
    if (!hasCost) {
        sentence = 'Enter the cost to see what’s left'
    } else if (over) {
        sentence = (
            <>
                <b>{format(typedTotal - cost)}</b> over the cost · lower an amount
            </>
        )
    } else if (exact) {
        sentence = (
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <IconCheck size={14} stroke={3} />
                <span>
                    <b>Adds up</b> to {format(cost)}
                </span>
            </Box>
        )
    } else {
        sentence = (
            <>
                <Box component="b" sx={{ color: bad ? 'inherit' : colors.primaryBlack }}>
                    {format(leftover)}
                </Box>
                {' left · split between '}
                <ButtonBase
                    aria-haspopup="menu"
                    aria-label={`Split between ${who}. Change`}
                    onClick={(e) => setAnchor(e.currentTarget)}
                    sx={{
                        ...pressTextSx,
                        fontFamily: 'inherit',
                        fontSize: 'inherit',
                        fontWeight: 700,
                        verticalAlign: 'baseline',
                        color: bad ? 'inherit' : colors.primaryBlack,
                        textDecoration: 'underline dotted',
                        textUnderlineOffset: '3px',
                        gap: '2px',
                    }}>
                    {who}
                    <IconChevronDown size={12} stroke={2.5} />
                </ButtonBase>
            </>
        )
    }

    const option = (value: CustomLeftover, title: string, hint: string) => (
        <MenuItem
            selected={leftoverTo === value}
            onClick={() => {
                onLeftoverToChange(value)
                setAnchor(null)
            }}
            sx={{ display: 'block', paddingY: 1, whiteSpace: 'normal' }}>
            <Typography sx={{ fontSize: 14, fontWeight: 700, color: colors.primaryBlack }}>{title}</Typography>
            <Typography sx={{ fontSize: 12, lineHeight: 1.35, whiteSpace: 'normal', color: colors.primaryBrown }}>
                {hint}
            </Typography>
        </MenuItem>
    )

    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                height: 40,
                paddingLeft: '10px',
                paddingRight: '4px',
                boxShadow: `inset 0 1px 0 ${colors.primaryBlack}1f`,
            }}>
            <Typography
                role={bad ? 'alert' : undefined}
                sx={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: 12.5,
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    color: bad ? toneColors.negative : exact ? toneColors.positive : colors.primaryBrown,
                }}>
                {sentence}
            </Typography>
            <ButtonBase
                aria-label="Clear the amounts (even split)"
                onClick={onReset}
                sx={{
                    ...pressIconSx,
                    flexShrink: 0,
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    color: colors.primaryBrown,
                }}>
                <IconArrowBackUp size={17} stroke={2} />
            </ButtonBase>
            <Menu
                {...selectMenuProps}
                // Narrow enough to stay on a phone screen; the hints wrap
                PaperProps={{ sx: { ...selectMenuProps.PaperProps.sx, maxWidth: 260 } }}
                anchorEl={anchor}
                open={anchor !== null}
                onClose={() => setAnchor(null)}>
                {option(
                    'rest',
                    blankNames.length > 0 ? blankLabel(blankNames) : 'Whoever’s left blank',
                    'Whoever has no amount set'
                )}
                {option('everyone', 'Everyone', 'On top of the amounts — shared stuff, tax, tip')}
            </Menu>
        </Box>
    )
}
