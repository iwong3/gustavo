/**
 * Tests for spend attribution (lib/spend.ts computeSpendAttribution): an
 * exchange puts its USD into spend once, logged local-currency expenses draw
 * the payer's cash pot down into their own categories, overspend is capped at
 * the cash exchanged, refunded ATM fees drop out — and debts never move.
 * Design: .claude/docs/plans/plan-local-currency-spend.md
 */
import { describe, expect, it } from 'vitest'

import {
    computeDebtMap,
    computeSpendAttribution,
    computeTripStats,
    expenseShareForUser,
    isValidExchangeFee,
    type SpendExpense,
} from '../lib/spend'

/** Runtime truth: BIGINT ids arrive as strings. */
const asId = (id: string) => id as unknown as number
const IVAN = asId('1')
const JENNY = asId('2')

type Lean = SpendExpense & { date: string }

const row = (overrides: Partial<Lean>): Lean => ({
    date: '2026-07-13',
    costOriginal: 90,
    currency: 'USD',
    costConvertedUsd: null as unknown as number, // app-created rows never store it
    categorySlug: 'food',
    localCurrencyReceived: null,
    exchangeFeeLocal: null,
    paidBy: { id: IVAN },
    isEveryone: false,
    splitBetween: [{ id: IVAN }, { id: JENNY }],
    coveredParticipants: [],
    ...overrides,
})

const exchange = (payer: number, usdPaid: number, charged: number, currency = 'JPY', fee: number | null = null) =>
    row({
        categorySlug: 'currency_exchange',
        currency,
        costOriginal: usdPaid,
        localCurrencyReceived: charged,
        exchangeFeeLocal: fee,
        paidBy: { id: payer },
        splitBetween: [{ id: payer }],
    })

const local = (payer: number, amount: number, overrides: Partial<Lean> = {}) =>
    row({
        currency: 'JPY',
        costOriginal: amount,
        categorySlug: 'transit',
        paidBy: { id: payer },
        ...overrides,
    })

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const total = (expenses: SpendExpense[]) => {
    const { valueOf } = computeSpendAttribution(expenses)
    return sum(expenses.map(valueOf))
}
const potOf = (expenses: SpendExpense[], payer: number, currency = 'JPY') =>
    computeSpendAttribution(expenses).pots.find(
        (p) => String(p.payerId) === String(payer) && p.currency === currency
    )

describe('computeSpendAttribution', () => {
    it('counts exchanged cash once: the worked example', () => {
        // Ivan: $100 → ¥15,000 (150 ¥/$); ¥1,500 bus split with Jenny
        const ex = exchange(IVAN, 100, 15000)
        const bus = local(IVAN, 1500)
        const expenses = [ex, bus]
        const { valueOf, pots } = computeSpendAttribution(expenses)

        expect(valueOf(bus)).toBeCloseTo(10) // Transit
        expect(valueOf(ex)).toBeCloseTo(90) // leftover cash
        expect(total(expenses)).toBeCloseTo(100) // not $110

        const share = (id: number) =>
            sum(expenses.map((e) => expenseShareForUser(e, id, valueOf(e), 2)))
        expect(share(IVAN)).toBeCloseTo(95)
        expect(share(JENNY)).toBeCloseTo(5)

        expect(pots).toHaveLength(1)
        expect(pots[0]).toMatchObject({ cash: 15000, spentLocal: 1500, leftoverLocal: 13500, overageLocal: 0 })
        expect(pots[0].leftoverUsd).toBeCloseTo(90)
        expect(pots[0].rate).toBeCloseTo(150)
    })

    it('holds the invariant across payers, currencies, fees and overspend', () => {
        const expenses = [
            row({ costOriginal: 40 }), // USD dinner
            row({ costOriginal: 12.5, paidBy: { id: JENNY } }), // USD
            exchange(IVAN, 100, 15000, 'JPY', 220),
            exchange(IVAN, 50, 7400, 'JPY'),
            exchange(JENNY, 80, 12000, 'JPY', 110),
            exchange(JENNY, 70, 95000, 'KRW'),
            local(IVAN, 3200),
            local(IVAN, 18000, { categorySlug: 'food' }),
            local(JENNY, 4000),
            local(JENNY, 120000, { currency: 'KRW', categorySlug: 'shopping' }), // overspent
        ]
        const { pots } = computeSpendAttribution(expenses)
        const usd = 40 + 12.5
        const exchangedNet = sum(pots.map((p) => p.usdPaid - (p.rate > 0 ? p.feeLocal / p.rate : 0)))
        expect(total(expenses)).toBeCloseTo(usd + exchangedNet, 9)
        // ...which is the USD paid minus the refunded fees
        expect(exchangedNet).toBeCloseTo(300 - 220 / (22400 / 150) - 110 / 150, 9)
    })

    it('caps overspend at the cash exchanged, scaling every local expense alike', () => {
        // ¥15,000 exchanged, ¥20,000 logged ⇒ scale 0.75
        const ex = exchange(IVAN, 100, 15000)
        const a = local(IVAN, 10000)
        const b = local(IVAN, 10000, { categorySlug: 'food' })
        const expenses = [ex, a, b]
        const { valueOf } = computeSpendAttribution(expenses)

        expect(valueOf(a)).toBeCloseTo(50)
        expect(valueOf(b)).toBeCloseTo(50)
        expect(valueOf(ex)).toBeCloseTo(0)
        expect(total(expenses)).toBeCloseTo(100) // = what was exchanged
        expect(potOf(expenses, IVAN)).toMatchObject({ overageLocal: 5000, leftoverLocal: 0 })
    })

    it("gives a payer who never exchanged an empty pot (spend $0, flagged) when the trip has exchanges", () => {
        const expenses = [exchange(IVAN, 100, 15000), local(JENNY, 1500)]
        const { valueOf } = computeSpendAttribution(expenses)
        expect(valueOf(expenses[1])).toBe(0)
        expect(potOf(expenses, JENNY)).toMatchObject({ cash: 0, spentLocal: 1500, overageLocal: 1500, rate: 0 })
        expect(total(expenses)).toBeCloseTo(100)
    })

    it("keeps today's valuation in a currency the trip has no exchanges in (older trips)", () => {
        const legacy = row({ currency: 'EUR', costOriginal: 90, costConvertedUsd: 100 })
        const yen = local(IVAN, 1500, { costConvertedUsd: 10 }) // backfilled, no JPY exchange logged
        const expenses = [legacy, yen, row({ costOriginal: 20 })]
        const { valueOf, pots } = computeSpendAttribution(expenses)
        expect(valueOf(legacy)).toBe(100)
        expect(valueOf(yen)).toBe(10) // not capped to $0
        expect(pots).toHaveLength(0)
        expect(total(expenses)).toBeCloseTo(130)
    })

    it('keeps the market rate with a refunded fee, but drops the fee from spend', () => {
        // ¥15,000 charged = ¥14,850 cash + ¥150 fee, for $100 ⇒ 150 ¥/$
        const ex = exchange(IVAN, 100, 15000, 'JPY', 150)
        const bus = local(IVAN, 1500)
        const expenses = [ex, bus]
        const { valueOf } = computeSpendAttribution(expenses)
        expect(valueOf(bus)).toBeCloseTo(10) // same as without a fee
        expect(valueOf(ex)).toBeCloseTo(89) // (14,850 − 1,500) / 150
        expect(total(expenses)).toBeCloseTo(99) // $1 fee refunded
        expect(potOf(expenses, IVAN)).toMatchObject({ cash: 14850, feeLocal: 150, leftoverLocal: 13350 })
    })

    it('caps against cash received, not the amount charged', () => {
        // ¥1,100 charged incl. ¥100 fee: spending ¥1,050 is ¥50 over
        const expenses = [exchange(IVAN, 10, 1100, 'JPY', 100), local(IVAN, 1050)]
        expect(potOf(expenses, IVAN)?.overageLocal).toBeCloseTo(50)
        expect(total(expenses)).toBeCloseTo(10 - 100 / 110)
    })

    it('spreads the leftover across exchange rows by their cash', () => {
        const big = exchange(IVAN, 100, 15000)
        const small = exchange(IVAN, 50, 7500)
        const expenses = [big, small, local(IVAN, 4500)]
        const { valueOf } = computeSpendAttribution(expenses)
        // 150 ¥/$; leftover ¥18,000 = $120, split 2:1
        expect(valueOf(big)).toBeCloseTo(80)
        expect(valueOf(small)).toBeCloseTo(40)
    })

    it('values an exchange with nothing received at the USD paid, outside any pot', () => {
        const broken = exchange(IVAN, 100, 0)
        const expenses = [broken]
        expect(computeSpendAttribution(expenses).valueOf(broken)).toBe(100)
        expect(computeSpendAttribution(expenses).pots).toHaveLength(0)
    })

    it('carries treated shares to the payer with the spend value', () => {
        const ex = exchange(IVAN, 100, 15000)
        const bus = local(IVAN, 1500, { coveredParticipants: [{ id: JENNY }] })
        const expenses = [ex, bus]
        const { valueOf } = computeSpendAttribution(expenses)
        const share = (id: number) =>
            sum(expenses.map((e) => expenseShareForUser(e, id, valueOf(e), 2)))
        expect(share(IVAN)).toBeCloseTo(100) // 90 leftover + the whole bus
        expect(share(JENNY)).toBeCloseTo(0)
    })

    it('falls back to getExpenseUsdValue for rows it was not computed from', () => {
        const { valueOf } = computeSpendAttribution([exchange(IVAN, 100, 15000)])
        expect(valueOf(row({ costOriginal: 42 }))).toBe(42)
        expect(valueOf(local(IVAN, 1500))).toBeCloseTo(10) // payer's rate, uncapped
    })
})

describe('debts are untouched by spend attribution', () => {
    const owed = (expenses: SpendExpense[], from: number, to: number, people = 2) =>
        computeDebtMap(expenses, people).debtMap.get(from)?.get(to) ?? 0

    it('owes a yen expense at full value even when the payer overspent', () => {
        // Ivan logged more yen than he exchanged; Jenny still owes half the bus
        const expenses = [exchange(IVAN, 10, 1500), local(IVAN, 1500), local(IVAN, 1500)]
        expect(owed(expenses, JENNY, IVAN)).toBeCloseTo(10) // 2 × ¥750 at 150 ¥/$
    })

    it('ignores the refunded fee (rate stays charged ÷ USD paid)', () => {
        const withFee = [exchange(IVAN, 100, 15000, 'JPY', 300), local(IVAN, 1500)]
        const withoutFee = [exchange(IVAN, 100, 15000), local(IVAN, 1500)]
        expect(owed(withFee, JENNY, IVAN)).toBeCloseTo(owed(withoutFee, JENNY, IVAN), 9)
        expect(owed(withFee, JENNY, IVAN)).toBeCloseTo(5)
    })

    it('still uses the pooled rate for a payer who never exchanged', () => {
        const expenses = [exchange(IVAN, 100, 15000), local(JENNY, 1500)]
        expect(owed(expenses, IVAN, JENNY)).toBeCloseTo(5)
    })
})

describe('computeTripStats spend', () => {
    it('totals with the attribution, nets with debts', () => {
        const stats = computeTripStats({
            expenses: [exchange(IVAN, 100, 15000), local(IVAN, 1500, { date: '2026-07-14' })],
            participantIds: [IVAN, JENNY],
            settlements: [],
            currentUserId: IVAN,
            todayIso: '2026-07-14',
        })
        expect(stats.totalSpendUsd).toBeCloseTo(100)
        expect(stats.yourShareUsd).toBeCloseTo(95)
        expect(stats.yourTodayUsd).toBeCloseTo(5)
        expect(stats.yourNetUsd).toBeCloseTo(5) // Jenny owes half the bus
    })
})

describe('isValidExchangeFee', () => {
    it('accepts no fee, or 0 ≤ fee < charged', () => {
        expect(isValidExchangeFee(undefined, 1100)).toBe(true)
        expect(isValidExchangeFee(null, 1100)).toBe(true)
        expect(isValidExchangeFee(0, 1100)).toBe(true)
        expect(isValidExchangeFee(100, 1100)).toBe(true)
        expect(isValidExchangeFee(100)).toBe(true) // partial update
    })

    it('rejects negative, non-numeric, or ≥ charged fees', () => {
        expect(isValidExchangeFee(-1, 1100)).toBe(false)
        expect(isValidExchangeFee('100', 1100)).toBe(false)
        expect(isValidExchangeFee(NaN, 1100)).toBe(false)
        expect(isValidExchangeFee(1100, 1100)).toBe(false)
    })
})
