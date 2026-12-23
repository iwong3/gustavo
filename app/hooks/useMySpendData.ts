'use client'

import dayjs from 'dayjs'
import { useCallback, useMemo, useState } from 'react'

import { useSpendData } from 'providers/spend-data-provider'
import { useTripData } from 'providers/trip-data-provider'
import { categoryLooksFromExpenses, getColorForCategory, getLocationColor } from 'utils/icons'

import { colors } from '@/lib/colors'
import { FormattedMoney } from 'utils/currency'
import { expenseShareForUser } from '@/lib/spend'
import { taxRefundUsd } from '@/lib/tax-refund'
import { tripLengthDays } from '@/lib/trip-dates'
import { useToday } from 'hooks/use-today'
import { TYPING_DELAY, useUrlView } from 'hooks/use-url-view'
import { dateParam, oneOf } from 'utils/view-params'
import type { Expense, UserSummary } from '@/lib/types'

const DIMENSIONS = ['day', 'category', 'location'] as const
export type MySpendDimension = (typeof DIMENSIONS)[number]

const SORTS = ['date-asc', 'date-desc', 'amount-desc', 'amount-asc'] as const
export type MySpendSort = (typeof SORTS)[number]

export type MySpendChartDatum = {
    key: string
    label: string
    value: number
    color: string
    /** Place view: first day spent there (orders the route) and how many
     *  distinct days had spending there. */
    firstDate?: string
    days?: number
    /** Category view: the same amount in local currency, shown under the
     *  USD (the leftover-cash row, e.g. "¥13,500"; several joined by " · "). */
    localAmount?: string
}

/** An expense paired with the selected person's share of it. */
export type MySpendRow = {
    expense: Expense
    /** Gross share — spending reads what was paid at the register. */
    share: number
    /** This person's part of the tax refund (00049): gross share − the net
     *  share debts use. 0 when the expense has no refund. */
    refundShare: number
    /** Group total in USD for spend — getSpendValue, so exchanged cash counts
     *  once: an exchange row is only its leftover cash, a yen expense its
     *  (capped) share of the payer's cash. NOT costConvertedUsd, which is null
     *  at runtime for conversion-error rows (API NaN → JSON null). */
    usdTotal: number
}

export type MySpendFilters = {
    category: string | null
    location: string | null
    day: string | null // ISO YYYY-MM-DD
}

const EMPTY_FILTERS: MySpendFilters = { category: null, location: null, day: null }

function matchesSearch(exp: Expense, query: string): boolean {
    if (!query) return true
    const haystack = (
        exp.name +
        ' ' +
        (exp.categoryName ?? 'Other') +
        ' ' +
        (exp.locationName ?? '')
    ).toLowerCase()
    return query
        .toLowerCase()
        .split(/\s+/)
        .every((word) => haystack.includes(word))
}

function matchesFilters(
    exp: Expense,
    f: MySpendFilters,
    ignore?: MySpendDimension
): boolean {
    if (ignore !== 'category' && f.category !== null) {
        if ((exp.categoryName ?? 'Other') !== f.category) return false
    }
    if (ignore !== 'location' && f.location !== null) {
        if ((exp.locationName ?? 'Other') !== f.location) return false
    }
    if (ignore !== 'day' && f.day !== null) {
        if (exp.date !== f.day) return false
    }
    return true
}

export function useMySpendData() {
    const { trip } = useTripData()
    const { expenses, participants, getSpendValue, cashPots } = useSpendData()

    // Default to the logged-in user; fall back to the first participant when
    // viewing a public trip you're not part of.
    const defaultPersonId =
        participants.find((p) => String(p.id) === String(trip.currentUserId))?.id ??
        participants[0]?.id ??
        0
    const [personId, setPersonId] = useState<number>(defaultPersonId)
    const [dimension, setDimension] = useState<MySpendDimension>('category')
    const [filters, setFilters] = useState<MySpendFilters>(EMPTY_FILTERS)
    const [search, setSearch] = useState('')
    const [sort, setSort] = useState<MySpendSort>('date-asc')
    useUrlView(
        {
            // Always: "you" is someone else for whoever opens the link
            person: String(personId),
            view: dimension === 'category' ? null : dimension,
            category: filters.category,
            place: filters.location,
            day: filters.day,
            sort: sort === 'date-asc' ? null : sort,
        },
        (params) => {
            setPersonId(participants.find((p) => String(p.id) === params.get('person'))?.id ?? defaultPersonId)
            setDimension(oneOf(params.get('view'), DIMENSIONS, 'category'))
            setFilters({ category: params.get('category'), location: params.get('place'), day: dateParam(params.get('day')) })
            setSort(oneOf(params.get('sort'), SORTS, 'date-asc'))
        }
    )
    useUrlView({ q: search.trim() || null }, (params) => setSearch(params.get('q') ?? ''), { delay: TYPING_DELAY })

    const person: UserSummary | undefined = participants.find(
        (p) => String(p.id) === String(personId)
    )

    // Every expense the selected person has a share in
    const shareRows = useMemo((): MySpendRow[] => {
        const rows: MySpendRow[] = []
        for (const expense of expenses) {
            const usdTotal = getSpendValue(expense)
            // Shares are net of tax refunds (debts split the net cost), but
            // spending stays gross — so take the share as if no refund, and
            // carry the refund part separately for the "Tax refunds" line
            const share = expenseShareForUser(
                { ...expense, taxRefundUsd: null },
                personId,
                usdTotal,
                participants.length
            )
            const refundShare =
                taxRefundUsd(expense) > 0
                    ? share -
                      expenseShareForUser(expense, personId, usdTotal, participants.length)
                    : 0
            if (share > 0.005) rows.push({ expense, share, refundShare, usdTotal })
        }
        return rows
    }, [expenses, personId, getSpendValue, participants.length])

    // Rows matching all filters + search — drives stats and the list
    const filteredRows = useMemo(
        () =>
            shareRows.filter(
                (r) =>
                    matchesFilters(r.expense, filters) &&
                    matchesSearch(r.expense, search)
            ),
        [shareRows, filters, search]
    )

    // Chart ignores the active dimension's own filter so its bars stay
    // comparable (the selected bar highlights instead of standing alone)
    const chartRows = useMemo(
        () =>
            shareRows.filter(
                (r) =>
                    matchesFilters(r.expense, filters, dimension) &&
                    matchesSearch(r.expense, search)
            ),
        [shareRows, filters, search, dimension]
    )

    const chartData = useMemo((): MySpendChartDatum[] => {
        if (dimension === 'day') {
            // Domain: every trip day, plus any out-of-range expense dates.
            // An ongoing trip (no end date) has no fixed span — just the
            // days with spend.
            const totals = new Map<string, number>()
            if (trip.endDate != null) {
                const start = dayjs(trip.startDate + 'T00:00:00')
                const end = dayjs(trip.endDate + 'T00:00:00')
                for (
                    let d = start;
                    !d.isAfter(end);
                    d = d.add(1, 'day')
                ) {
                    totals.set(d.format('YYYY-MM-DD'), 0)
                }
            }
            for (const r of chartRows) {
                totals.set(
                    r.expense.date,
                    (totals.get(r.expense.date) ?? 0) + r.share
                )
            }
            return Array.from(totals.entries())
                .sort(([a], [b]) => (a < b ? -1 : 1))
                .map(([date, value]) => ({
                    key: date,
                    label: dayjs(date + 'T00:00:00').format('M/D'),
                    value,
                    color: colors.primaryYellow,
                }))
        }

        const totals = new Map<string, number>()
        // Place view extras: first date and distinct days per place
        const firstDates = new Map<string, string>()
        const dayCounts = new Map<string, Set<string>>()
        for (const r of chartRows) {
            const key =
                dimension === 'category'
                    ? (r.expense.categoryName ?? 'Other')
                    : (r.expense.locationName ?? 'Other')
            totals.set(key, (totals.get(key) ?? 0) + r.share)
            const first = firstDates.get(key)
            if (!first || r.expense.date < first) firstDates.set(key, r.expense.date)
            const days = dayCounts.get(key) ?? new Set<string>()
            days.add(r.expense.date)
            dayCounts.set(key, days)
        }
        // The exchange category only holds cash its payers haven't logged
        // spending (lib/spend.ts computeSpendAttribution), so it reads as
        // leftover cash, with the local amounts still in hand
        const exchangeNames = new Set(
            chartRows
                .filter((r) => r.expense.categorySlug === 'currency_exchange')
                .map((r) => r.expense.categoryName ?? 'Other')
        )
        const leftoverText = cashPots
            .filter((p) => String(p.payerId) === String(personId) && p.leftoverLocal >= 0.5)
            .map((p) => FormattedMoney(p.currency, 0).format(p.leftoverLocal))
            .join(' · ')
        // Categories carry their own colour on each expense
        const looks =
            dimension === 'category'
                ? categoryLooksFromExpenses(chartRows.map((r) => r.expense))
                : null
        return Array.from(totals.entries())
            .sort(([, a], [, b]) => b - a)
            .map(([name, value]) => ({
                key: name,
                label: dimension === 'category' && exchangeNames.has(name) ? 'Leftover cash' : name,
                localAmount:
                    dimension === 'category' && exchangeNames.has(name) && leftoverText
                        ? leftoverText
                        : undefined,
                value,
                color:
                    dimension === 'category'
                        ? getColorForCategory(name, looks?.get(name)?.color)
                        : getLocationColor(name),
                firstDate: firstDates.get(name),
                days: dayCounts.get(name)?.size ?? 0,
            }))
    }, [chartRows, dimension, trip.startDate, trip.endDate, cashPots, personId])

    const selectedChartKey = filters[dimension]

    // Tap a bar: single-select toggle on the active dimension
    const toggleChartKey = useCallback(
        (key: string) => {
            setFilters((prev) => ({
                ...prev,
                [dimension]: prev[dimension] === key ? null : key,
            }))
        },
        [dimension]
    )

    const clearFilter = useCallback((kind: MySpendDimension) => {
        setFilters((prev) => ({ ...prev, [kind]: null }))
    }, [])

    const sortedRows = useMemo(() => {
        const rows = [...filteredRows]
        switch (sort) {
            case 'amount-desc':
                return rows.sort((a, b) => b.share - a.share)
            case 'amount-asc':
                return rows.sort((a, b) => a.share - b.share)
            case 'date-desc':
                return rows.sort((a, b) =>
                    a.expense.date > b.expense.date ? -1 : 1
                )
            case 'date-asc':
            default:
                return rows.sort((a, b) =>
                    a.expense.date < b.expense.date ? -1 : 1
                )
        }
    }, [filteredRows, sort])

    const totalShare = useMemo(
        () => filteredRows.reduce((sum, r) => sum + r.share, 0),
        [filteredRows]
    )

    // Their part of the tax refunds in view — the line under the total
    const totalRefund = useMemo(
        () => filteredRows.reduce((sum, r) => sum + r.refundShare, 0),
        [filteredRows]
    )

    // The person's whole share, ignoring filters and search — the "of your
    // $1,862" context when a filter is on
    const overallTotal = useMemo(
        () => shareRows.reduce((sum, r) => sum + r.share, 0),
        [shareRows]
    )

    // Trip length for "Day X of Y" labels — null for an ongoing trip (no end
    // date). The per-day average still needs a span: an ongoing trip's is
    // start → today.
    const today = useToday()
    const tripDays = tripLengthDays(trip)
    const averageDays =
        tripDays ??
        Math.max(1, dayjs(today + 'T00:00:00').diff(dayjs(trip.startDate + 'T00:00:00'), 'day') + 1)

    const hasActiveFilters =
        filters.category !== null ||
        filters.location !== null ||
        filters.day !== null ||
        search !== ''

    return {
        person,
        personId,
        setPersonId,
        dimension,
        setDimension,
        filters,
        clearFilter,
        search,
        setSearch,
        sort,
        setSort,
        chartData,
        selectedChartKey,
        toggleChartKey,
        sortedRows,
        totalShare,
        totalRefund,
        overallTotal,
        tripDays,
        averageDays,
        expenseCount: filteredRows.length,
        hasActiveFilters,
    }
}
