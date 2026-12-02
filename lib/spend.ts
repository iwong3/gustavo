// Spend attribution + debt-map computation. Leaf file — must not import from
// component files (circular-import rule). Shared by the client
// spend-data-provider and the trips-list API route (boarding-pass stats), so
// the two can never disagree on the math.

import { applySettlements, computeNetBalances, simplifyDebts } from './debt'
import { expenseShares } from './expense-shares'
import type { SettlementRecord, TripStats } from './types'

/** Is `fee` an acceptable refunded ATM fee for an exchange that charged
 *  `charged` local units? Absent/null is fine (no fee). Otherwise a finite
 *  number >= 0 and below the amount charged — the cash received (charged − fee)
 *  must stay positive. `charged` unknown (a partial update) ⇒ only the sign is
 *  checked. Shared by the expense POST/PUT routes. */
export function isValidExchangeFee(fee: unknown, charged?: unknown): boolean {
    if (fee === undefined || fee === null) return true
    if (typeof fee !== 'number' || !Number.isFinite(fee) || fee < 0) return false
    if (typeof charged === 'number' && Number.isFinite(charged)) return fee < charged
    return true
}

/** The minimal expense shape the spend math needs. `Expense` satisfies it;
 *  the trips API builds lean objects server-side. Ids are opaque map keys
 *  (BIGINT strings at runtime) — no arithmetic, no `===` across sources. */
export type SpendExpense = {
    currency: string
    costOriginal: number
    costConvertedUsd: number
    categorySlug: string | null
    localCurrencyReceived: number | null
    /** Exchanges only: the refunded ATM fee inside localCurrencyReceived (the
     *  amount charged). Missing/null ⇒ no fee. */
    exchangeFeeLocal?: number | null
    paidBy: { id: number }
    isEveryone: boolean
    splitBetween: { id: number }[]
    coveredParticipants: { id: number }[]
    /** Who covers the treated shares; empty/missing ⇒ the payer. */
    coveringParticipants?: { id: number }[]
    /** Tax refund (USD, 00049): debts split the net cost; spend stays gross. */
    taxRefundUsd?: number | null
    /** Custom split amounts (00050); empty/missing ⇒ even. */
    ownAmounts?: { id: number; amount: number }[]
    /** Who shares a custom split's leftover (00051); null ⇒ 'everyone'. */
    customLeftover?: 'rest' | 'everyone' | null
}

// --- Blended exchange rate calculation ---

export type BlendedRates = {
    /** payerId → currency → rate (local per USD), from that person's own exchanges. */
    byPayer: Map<number, Map<string, number>>
    /** currency → rate pooled across EVERY payer's exchanges — the fallback for
     *  someone who spent local currency without recording an exchange themselves. */
    pooled: Map<string, number>
}

/** Compute blended exchange rates from currency exchange expenses: per payer
 *  (their own money-changing history) plus a trip-wide pool per currency. */
export function computeBlendedRates(expenses: SpendExpense[]): BlendedRates {
    // payerId → currency → { totalUsd, totalLocal }
    const pools = new Map<number, Map<string, { totalUsd: number; totalLocal: number }>>()

    for (const exp of expenses) {
        if (exp.categorySlug !== 'currency_exchange') continue
        if (!exp.localCurrencyReceived || exp.localCurrencyReceived <= 0) continue

        const payerId = exp.paidBy.id
        const currency = exp.currency !== 'USD' ? exp.currency : 'USD'
        // For currency exchange: costOriginal is USD paid, localCurrencyReceived is local currency received
        const usdPaid = exp.costOriginal
        const localReceived = exp.localCurrencyReceived

        const payerPools = pools.get(payerId) ?? new Map()
        const pool = payerPools.get(currency) ?? { totalUsd: 0, totalLocal: 0 }
        pool.totalUsd += usdPaid
        pool.totalLocal += localReceived
        payerPools.set(currency, pool)
        pools.set(payerId, payerPools)
    }

    // Convert pools to rates: rate = totalLocal / totalUsd
    const byPayer = new Map<number, Map<string, number>>()
    const pooledTotals = new Map<string, { totalUsd: number; totalLocal: number }>()
    pools.forEach((currencyPools, payerId) => {
        const payerRates = new Map<string, number>()
        currencyPools.forEach((pool, currency) => {
            if (pool.totalUsd > 0) {
                payerRates.set(currency, pool.totalLocal / pool.totalUsd)
            }
            const agg = pooledTotals.get(currency) ?? { totalUsd: 0, totalLocal: 0 }
            agg.totalUsd += pool.totalUsd
            agg.totalLocal += pool.totalLocal
            pooledTotals.set(currency, agg)
        })
        byPayer.set(payerId, payerRates)
    })

    const pooled = new Map<string, number>()
    pooledTotals.forEach((pool, currency) => {
        if (pool.totalUsd > 0) pooled.set(currency, pool.totalLocal / pool.totalUsd)
    })

    return { byPayer, pooled }
}

/** Get the USD value of an expense, using blended rates for non-USD local
 *  currency expenses: the payer's own rate → the trip-wide pooled rate → the
 *  stored costConvertedUsd → 0. (The pooled step keeps a yen expense from
 *  valuing at $0 just because its payer never exchanged money themselves.) */
export function getExpenseUsdValue(
    exp: SpendExpense,
    blendedRates: BlendedRates
): number {
    // Currency exchange expenses are already in USD (costOriginal = USD paid)
    if (exp.categorySlug === 'currency_exchange') {
        return exp.costOriginal
    }

    // USD expenses — use directly
    if (exp.currency === 'USD') {
        return exp.costOriginal
    }

    // Non-USD expense — the payer's own blended rate first
    const payerRate = blendedRates.byPayer.get(exp.paidBy.id)?.get(exp.currency)
    if (payerRate && payerRate > 0) {
        return exp.costOriginal / payerRate
    }

    // Someone else changed money on this trip — use the pooled rate
    const pooledRate = blendedRates.pooled.get(exp.currency)
    if (pooledRate && pooledRate > 0) {
        return exp.costOriginal / pooledRate
    }

    // Fallback: the stored costConvertedUsd (backfilled legacy rows). Runtime
    // truth: this is null on app-created rows and conversion errors — never
    // return a non-number.
    return Number.isFinite(exp.costConvertedUsd) ? exp.costConvertedUsd : 0
}

// --- Spend attribution (summaries: totals, breakdowns, shares) ---

/** One payer's cash in one currency: everything they exchanged into it, and
 *  how much of it their logged local-currency expenses account for. */
export type CashPot = {
    /** As on the expense rows (a BIGINT string at runtime) — compare with String(). */
    payerId: number
    currency: string
    /** USD paid across the payer's exchanges into this currency. */
    usdPaid: number
    /** Local amount charged (cash + ATM fees) — the rate's numerator. */
    charged: number
    /** Refunded ATM fees inside `charged`, local units. */
    feeLocal: number
    /** Cash actually received: charged − fees. */
    cash: number
    /** Local per USD (charged / usdPaid), the rate debts use too. 0 when the
     *  payer never exchanged (an empty pot). */
    rate: number
    /** Local amount of the payer's logged expenses in this currency. */
    spentLocal: number
    /** Logged spend beyond the cash exchanged (local units); > 0 ⇒ warn. */
    overageLocal: number
    /** Cash not accounted for by logged expenses (local units). */
    leftoverLocal: number
    /** leftoverLocal in USD — what the exchange rows still count for in spend. */
    leftoverUsd: number
}

export type SpendAttribution = {
    /** USD value of an expense for SPEND SUMMARIES. Keyed by object identity:
     *  pass rows from the same array the attribution was computed from
     *  (filtered/sorted subsets are fine — same objects). Unknown rows fall
     *  back to getExpenseUsdValue. */
    valueOf: (exp: SpendExpense) => number
    /** Every payer × currency pot, for the leftover-cash and overspend UI. */
    pots: CashPot[]
}

// Local-unit noise floor (NUMERIC(12,2) sums in float) for the overspend flag
const LOCAL_EPSILON = 0.005

/**
 * Spend-summary values that count exchanged cash ONCE. An exchange puts its
 * USD into spend; a logged local-currency expense paid from that cash would
 * otherwise count again on top. So each payer's exchanges form a cash pot per
 * currency, and their logged local expenses draw it down:
 *
 *   - a local expense is worth  costOriginal / rate × scale  (its category,
 *     day and place get it), where rate = the payer's charged / USD paid —
 *     the same rate debts use — and scale caps the payer's logged spend at the
 *     cash they exchanged (scale = cash / spent when they overspent, else 1);
 *   - the payer's exchange rows keep only the leftover (cash − spent) / rate,
 *     split across them by each row's cash;
 *   - refunded ATM fees (exchangeFeeLocal) are in the rate but not the cash,
 *     so their USD value drops out of spend.
 *
 * Invariant: Σ valueOf = Σ USD expenses + Σ (usdPaid − fee / rate) + every
 * row outside the pot model at its getExpenseUsdValue. Outside the model:
 * local-currency expenses in a currency the trip has NO exchange in (older,
 * backfilled trips keep their stored conversions — not capped to $0), and
 * exchange rows with nothing received.
 *
 * In a currency the trip does have exchanges in, a payer who never exchanged
 * has an empty pot: their local spend counts $0 here and shows as overspend.
 * (Debts still value it at the trip-wide pooled rate — getExpenseUsdValue.)
 */
export function computeSpendAttribution(expenses: SpendExpense[]): SpendAttribution {
    const blendedRates = computeBlendedRates(expenses)

    type PotAcc = CashPot & { exchangeRows: { exp: SpendExpense; cash: number }[] }
    const pots = new Map<string, PotAcc>()
    const keyOf = (payerId: number, currency: string) => `${String(payerId)}|${currency}`
    const potFor = (payerId: number, currency: string): PotAcc => {
        const key = keyOf(payerId, currency)
        let pot = pots.get(key)
        if (!pot) {
            pot = {
                payerId,
                currency,
                usdPaid: 0,
                charged: 0,
                feeLocal: 0,
                cash: 0,
                rate: 0,
                spentLocal: 0,
                overageLocal: 0,
                leftoverLocal: 0,
                leftoverUsd: 0,
                exchangeRows: [],
            }
            pots.set(key, pot)
        }
        return pot
    }
    const isPotExchange = (exp: SpendExpense) =>
        exp.categorySlug === 'currency_exchange' &&
        exp.currency !== 'USD' &&
        Number(exp.localCurrencyReceived) > 0 &&
        exp.costOriginal > 0

    // 1. Fill pots from exchanges (same rows computeBlendedRates rates)
    for (const exp of expenses) {
        if (!isPotExchange(exp)) continue
        const charged = Number(exp.localCurrencyReceived)
        const rawFee = Number(exp.exchangeFeeLocal)
        const fee = Number.isFinite(rawFee) ? Math.min(Math.max(rawFee, 0), charged) : 0
        const pot = potFor(exp.paidBy.id, exp.currency)
        pot.usdPaid += exp.costOriginal
        pot.charged += charged
        pot.feeLocal += fee
        pot.cash += charged - fee
        pot.exchangeRows.push({ exp, cash: charged - fee })
    }
    const potCurrencies = new Set(Array.from(pots.values(), (p) => p.currency))

    // 2. Draw them down with each payer's logged local-currency spend
    const isPotSpend = (exp: SpendExpense) =>
        exp.categorySlug !== 'currency_exchange' &&
        exp.currency !== 'USD' &&
        potCurrencies.has(exp.currency)
    for (const exp of expenses) {
        if (!isPotSpend(exp) || !Number.isFinite(exp.costOriginal)) continue
        potFor(exp.paidBy.id, exp.currency).spentLocal += exp.costOriginal
    }

    // 3. Settle each pot
    const scaleByKey = new Map<string, number>()
    pots.forEach((pot, key) => {
        pot.rate = pot.usdPaid > 0 ? pot.charged / pot.usdPaid : 0
        const used = Math.min(pot.spentLocal, pot.cash)
        scaleByKey.set(key, pot.spentLocal > 0 ? used / pot.spentLocal : 1)
        const overage = pot.spentLocal - pot.cash
        pot.overageLocal = overage > LOCAL_EPSILON ? overage : 0
        pot.leftoverLocal = Math.max(pot.cash - used, 0)
        pot.leftoverUsd = pot.rate > 0 ? pot.leftoverLocal / pot.rate : 0
    })

    // 4. Per-expense spend values
    const values = new Map<SpendExpense, number>()
    pots.forEach((pot) => {
        for (const row of pot.exchangeRows) {
            values.set(row.exp, pot.cash > 0 ? pot.leftoverUsd * (row.cash / pot.cash) : 0)
        }
    })
    for (const exp of expenses) {
        if (!isPotSpend(exp)) continue
        const key = keyOf(exp.paidBy.id, exp.currency)
        const pot = pots.get(key)!
        const scale = scaleByKey.get(key) ?? 0
        const value = pot.rate > 0 ? (exp.costOriginal / pot.rate) * scale : 0
        values.set(exp, Number.isFinite(value) ? value : 0)
    }

    const valueOf = (exp: SpendExpense): number => {
        const v = values.get(exp)
        if (v !== undefined) return v
        const usd = getExpenseUsdValue(exp, blendedRates)
        return Number.isFinite(usd) ? usd : 0
    }

    return {
        valueOf,
        // Public shape only — the exchange rows were working state
        pots: Array.from(pots.values(), (pot): CashPot => {
            const { exchangeRows, ...rest } = pot
            void exchangeRows
            return rest
        }),
    }
}

// --- Debt calculation ---

/** Who owes whom, from expenses alone (settlements fold in separately via
 *  applySettlements). Values each expense with getExpenseUsdValue — NOT the
 *  spend attribution: a debt is about who paid for what, so a yen dinner is
 *  owed at its full value whether or not the payer's cash pot covers it. */
export function computeDebtMap(
    expenses: SpendExpense[],
    participantCount: number
): { debtMap: Map<number, Map<number, number>> } {
    const blendedRates = computeBlendedRates(expenses)
    const debtMap = new Map<number, Map<number, number>>()

    for (const exp of expenses) {
        const usdValue = getExpenseUsdValue(exp, blendedRates)
        const payerId = exp.paidBy.id

        // Everyone but the payer owes the payer their share (treated people
        // have none; coverers carry theirs plus the treat — lib/expense-shares)
        for (const { id, share } of expenseShares(exp, usdValue, participantCount)) {
            if (String(id) === String(payerId)) continue
            const owes = debtMap.get(id) ?? new Map()
            owes.set(payerId, (owes.get(payerId) ?? 0) + share)
            debtMap.set(id, owes)
        }
    }

    return { debtMap }
}

// --- Per-person share attribution ---

/**
 * How much of one expense a user is really responsible for, matching the
 * netSpendByPerson semantics in spend-data-provider: the expense splits
 * evenly across its participants, except covered ("treat") participants,
 * whose shares are split across the coverers (the payer by default).
 *
 * `usdValue` is passed in (rather than derived here) so callers can use the
 * blended-exchange-rate value from useSpendData().getUsdValue.
 */
export function expenseShareForUser(
    exp: Pick<
        SpendExpense,
        | 'isEveryone'
        | 'splitBetween'
        | 'coveredParticipants'
        | 'coveringParticipants'
        | 'paidBy'
        | 'taxRefundUsd'
        | 'ownAmounts'
        | 'customLeftover'
        | 'costOriginal'
    >,
    userId: number,
    usdValue: number,
    participantCount: number
): number {
    // String() both sides — ids are BIGINT strings at runtime and callers may
    // hold the user id from a different source than the expense rows.
    let share = 0
    for (const s of expenseShares(exp, usdValue, participantCount)) {
        if (String(s.id) === String(userId)) share += s.share
    }
    return share
}

// --- Boarding-pass stats (trips list) ---

export type TripStatsSettlement = Pick<SettlementRecord, 'fromUserId' | 'toUserId' | 'amountUsd'>

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * Per-trip aggregates for the trips-list boarding passes. Pure — the API
 * route feeds it lean rows; tests feed it fixtures.
 *
 * Ids may arrive as BIGINT strings; every id comparison here goes through
 * String(). Callers must pass `expenses`, `participantIds`, `settlements`,
 * and `currentUserId` with ids from the same DB source (no pre-mixing of
 * parsed and raw ids).
 */
export function computeTripStats(input: {
    expenses: (SpendExpense & { date: string })[]
    participantIds: number[]
    settlements: TripStatsSettlement[]
    currentUserId: number
    /** YYYY-MM-DD — "today" for the yourTodayUsd bucket. */
    todayIso: string
}): Omit<TripStats, 'latestExpense'> {
    const { participantIds, settlements, currentUserId, todayIso } = input
    const me = String(currentUserId)

    // Divergence from the client: conversion-error rows carry a null/NaN
    // costConvertedUsd (the only non-finite source — costOriginal is NOT NULL).
    // Zero them here so one broken row can't NaN the whole pass, including
    // inside computeDebtMap's own USD derivation.
    const expenses = input.expenses.map((e) =>
        Number.isFinite(e.costConvertedUsd) ? e : { ...e, costConvertedUsd: 0 }
    )

    // Spend (total, your share, today) counts exchanged cash once — the same
    // attribution the trip pages use; debts below keep getExpenseUsdValue.
    const spend = computeSpendAttribution(expenses)

    let totalSpendUsd = 0
    let yourTodayUsd = 0
    let yourShareUsd = 0
    for (const exp of expenses) {
        const usd = spend.valueOf(exp)
        totalSpendUsd += usd
        // Spend is gross — what was paid at the register — like Insights
        // (useMySpendData); only debts split the cost net of a tax refund
        const share = expenseShareForUser({ ...exp, taxRefundUsd: null }, currentUserId, usd, participantIds.length)
        yourShareUsd += share
        if (exp.date === todayIso) yourTodayUsd += share
    }

    const { debtMap } = computeDebtMap(expenses, participantIds.length)
    const settled = applySettlements(debtMap, settlements)
    const idObjs = participantIds.map((id) => ({ id }))

    // MUST match the debts page's "All settled" check (simplifyDebts, its
    // default plan) — recorded settlements can leave sub-cent float residue
    // that a different netting method would surface as a phantom "$0.01".
    const isSettled = simplifyDebts(settled, idObjs).length === 0

    const mine = computeNetBalances(settled, idObjs).find((b) => String(b.userId) === me)
    const rawNet = mine?.netBalance ?? 0
    const yourNetUsd = isSettled || Math.abs(rawNet) < 0.005 ? 0 : round2(rawNet)

    return {
        expenseCount: expenses.length,
        totalSpendUsd: round2(totalSpendUsd),
        yourTodayUsd: round2(yourTodayUsd),
        yourShareUsd: round2(yourShareUsd),
        yourNetUsd,
        isSettled,
    }
}
