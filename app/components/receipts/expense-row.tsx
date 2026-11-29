'use client'

import { Box, Typography } from '@mui/material'
import dayjs from 'dayjs'

import { colors, pressRowSx } from '@/lib/colors'
import { expenseAreaLabel } from '@/lib/place-display'
import { isTaxFree, taxRefundUsd } from '@/lib/tax-refund'
import { IconReceiptTax } from '@tabler/icons-react'
import { CategoryIcon, InitialsIcon } from 'utils/icons'
import { FormattedMoney } from 'utils/currency'

import type { Expense } from '@/lib/types'
import type { ReactNode } from 'react'

interface ExpenseRowProps {
    expense: Expense
    onTap: (expense: Expense) => void
    /** When true, hides the date from the subtext (shown above the card instead). */
    hideDate?: boolean
    /** Extra column after the price + payer (the debts page adds each
     *  expense's effect on a balance). Spans the row's full height. */
    trailing?: ReactNode
}

export const ExpenseRow = ({ expense, onTap, hideDate = false, trailing }: ExpenseRowProps) => {
    // Area, e.g. "Shibuya, Tokyo" — the neighborhood is how anyone actually
    // remembers a place, and the city anchors it. Beats the old street fragment
    // ("1-22-7 Jinnan"), which told you nothing. Falls back to the trip location
    // name for places saved before migration 00039.
    const locationDisplay = expenseAreaLabel(expense.place, expense.locationName)

    // Currency-exchange rows store the USD PAID in costOriginal while `currency`
    // names the currency RECEIVED (see drawer-receipt.tsx) — format as USD, or
    // $200 would print as "¥200".
    const amountCurrency =
        expense.categorySlug === 'currency_exchange' ? 'USD' : expense.currency

    const expenseDate = dayjs(expense.date + 'T00:00:00')

    return (
        <Box
            onClick={() => onTap(expense)}
            sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                px: 1.5,
                py: 1.5,
                cursor: 'pointer',
                position: 'relative',
                // Conversion error red left accent
                ...(expense.conversionError && {
                    borderLeft: `3px solid ${colors.primaryRed}`,
                }),
                '&:active': pressRowSx['&:active'],
                transition: 'background-color 150ms ease',
            }}>
            {/* Category icon */}
            <CategoryIcon expense={expense} size={28} />

            {/* Name + date/location */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                    sx={{
                        fontSize: 14,
                        fontWeight: 700,
                        lineHeight: 1.3,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        color: colors.primaryBlack,
                    }}>
                    {expense.name}
                </Typography>
                {/* A flex row, not inline text: an inline pill sits on the
                    text baseline and rides high next to the date/place. Here
                    both centre on one line the subtext's own height (12px ×
                    1.3), so a tax-free row is no taller than any other. */}
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        minWidth: 0,
                        height: '15.6px',
                        mt: 0.25,
                    }}>
                    {/* Tax free: who handles the refund (+ how much), first
                        so the ellipsis eats the location, not the company */}
                    {isTaxFree(expense) && (
                        <Box
                            component="span"
                            sx={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '2px',
                                flexShrink: 0,
                                maxWidth: '75%',
                                height: '15.6px',
                                boxSizing: 'border-box',
                                padding: '0 5px',
                                border: `1px solid ${colors.primaryBlack}`,
                                borderRadius: '8px',
                                backgroundColor: colors.secondaryYellow,
                                color: colors.primaryBlack,
                                fontSize: 10.5,
                                fontWeight: 600,
                                lineHeight: 1,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                            }}>
                            <IconReceiptTax size={11} style={{ flexShrink: 0 }} />
                            <Box
                                component="span"
                                sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {expense.taxRefundCompany}
                                {taxRefundUsd(expense) > 0 &&
                                    ` · ${FormattedMoney('USD').format(taxRefundUsd(expense))}`}
                            </Box>
                        </Box>
                    )}
                    <Typography
                        sx={{
                            fontSize: 12,
                            color: 'text.secondary',
                            lineHeight: 1.3,
                            minWidth: 0,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                        }}>
                        {!hideDate && expenseDate.format('M/D')}
                        {!hideDate && locationDisplay && ' • '}
                        {hideDate ? (locationDisplay || '—') : locationDisplay}
                    </Typography>
                </Box>
            </Box>

            {/* Right: cost + payer icon stacked */}
            <Box sx={{
                flexShrink: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: 0.5,
            }}>
                <Typography
                    sx={{
                        fontSize: 14,
                        fontWeight: 700,
                        lineHeight: 1.2,
                        color: expense.conversionError
                            ? colors.primaryRed
                            : colors.primaryBlack,
                    }}>
                    {FormattedMoney(amountCurrency, 0).format(expense.costOriginal)}
                </Typography>
                <InitialsIcon
                    name={expense.paidBy.firstName}
                    initials={expense.paidBy.initials}
                    iconColor={expense.paidBy.iconColor}
                    sx={{ width: 20, height: 20, fontSize: 9 }}
                />
            </Box>
            {trailing}
        </Box>
    )
}
