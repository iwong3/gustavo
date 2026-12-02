/**
 * Debt simplification and settlement computation.
 *
 * The raw debtMap (lib/spend.ts computeDebtMap) tracks: userId → userId → gross amount owed.
 * This module folds in recorded payments, nets balances, and builds the
 * settle plans (fewest payments, pay who you owe — lib/debt-proof.ts).
 * Ids are opaque keys (BIGINT strings at runtime): never Math or `===` on them.
 */

import { expenseShares } from './expense-shares'
import type { Expense, SettlementRecord, UserSummary } from './types'

// --- Types ---

/** A single simplified settlement: debtor pays creditor this amount. */
export type Settlement = {
    debtorId: number
    creditorId: number
    amount: number // always positive, in USD
}

/** Per-person balance summary. */
export type PersonBalance = {
    userId: number
    netBalance: number // positive = is owed money, negative = owes money
    totalPaid: number  // total this person paid for others
    totalOwed: number  // total this person owes others
}

// --- Recorded settlements ---

/**
 * Fold recorded payments into the debt map. A settlement fromUser → toUser of
 * $X means the payer handed over real money, which is modelled as a
 * reverse-direction gross debt (toUser now "owes" fromUser $X) so it nets out
 * against the original debt everywhere downstream — pairwise nets, the
 * simplified plan, and the money map all see the reduced amounts.
 *
 * Returns a new map; the input is never mutated. Ids are used as opaque map
 * keys (BIGINT strings at runtime) — no arithmetic or `===` casts.
 */
export function applySettlements(
    debtMap: Map<number, Map<number, number>>,
    settlements: Pick<SettlementRecord, 'fromUserId' | 'toUserId' | 'amountUsd'>[]
): Map<number, Map<number, number>> {
    if (settlements.length === 0) return debtMap
    const out = new Map<number, Map<number, number>>()
    debtMap.forEach((creditors, debtorId) => out.set(debtorId, new Map(creditors)))
    for (const s of settlements) {
        if (!Number.isFinite(s.amountUsd) || s.amountUsd <= 0) continue
        const owes = out.get(s.toUserId) ?? new Map<number, number>()
        owes.set(s.fromUserId, (owes.get(s.fromUserId) ?? 0) + s.amountUsd)
        out.set(s.toUserId, owes)
    }
    return out
}

// --- Debt simplification (minimum transactions) ---

/**
 * Compute net balance per person from the raw debtMap.
 * Positive = person is owed money (creditor). Negative = person owes money (debtor).
 */
export function computeNetBalances(
    debtMap: Map<number, Map<number, number>>,
    participants: Pick<UserSummary, 'id'>[]
): PersonBalance[] {
    // Track totals for each person
    const totalPaid = new Map<number, number>() // what others owe this person
    const totalOwed = new Map<number, number>() // what this person owes others

    debtMap.forEach((creditors, debtorId) => {
        creditors.forEach((amount, creditorId) => {
            totalOwed.set(debtorId, (totalOwed.get(debtorId) ?? 0) + amount)
            totalPaid.set(creditorId, (totalPaid.get(creditorId) ?? 0) + amount)
        })
    })

    return participants.map((p) => {
        const paid = totalPaid.get(p.id) ?? 0
        const owed = totalOwed.get(p.id) ?? 0
        return {
            userId: p.id,
            netBalance: paid - owed, // positive = is owed, negative = owes
            totalPaid: paid,
            totalOwed: owed,
        }
    })
}

/**
 * Simplify debts to minimum number of transactions.
 * Uses a greedy algorithm: repeatedly match the largest debtor with the largest creditor.
 */
export function simplifyDebts(
    debtMap: Map<number, Map<number, number>>,
    participants: Pick<UserSummary, 'id'>[]
): Settlement[] {
    const balances = computeNetBalances(debtMap, participants)

    // Separate into debtors (negative balance) and creditors (positive balance)
    const debtors: { userId: number; amount: number }[] = []
    const creditors: { userId: number; amount: number }[] = []

    for (const b of balances) {
        if (b.netBalance < -0.005) {
            debtors.push({ userId: b.userId, amount: -b.netBalance }) // make positive
        } else if (b.netBalance > 0.005) {
            creditors.push({ userId: b.userId, amount: b.netBalance })
        }
    }

    // Sort both descending by amount
    debtors.sort((a, b) => b.amount - a.amount)
    creditors.sort((a, b) => b.amount - a.amount)

    const settlements: Settlement[] = []
    let di = 0
    let ci = 0

    while (di < debtors.length && ci < creditors.length) {
        const debtor = debtors[di]
        const creditor = creditors[ci]
        const amount = Math.min(debtor.amount, creditor.amount)

        if (amount > 0.005) {
            settlements.push({
                debtorId: debtor.userId,
                creditorId: creditor.userId,
                amount: Math.round(amount * 100) / 100,
            })
        }

        debtor.amount -= amount
        creditor.amount -= amount

        if (debtor.amount < 0.005) di++
        if (creditor.amount < 0.005) ci++
    }

    return settlements
}

/**
 * Direct pairwise net settlements: for every pair, the single net of what each
 * owes the other, with NO cross-person simplification. Produces more payments
 * than {@link simplifyDebts} but each is exactly what one person owes another —
 * nothing is rerouted through a third party, so the numbers match what users
 * expect ("I owe Ana $12, I owe Bo $5").
 *
 * Looks debts up by participant id via Map.get (never Math/`===` on ids) so it
 * is correct for the BIGINT-string ids that arrive at runtime.
 */
export function directPairwiseSettlements(
    debtMap: Map<number, Map<number, number>>,
    participants: Pick<UserSummary, 'id'>[]
): Settlement[] {
    const settlements: Settlement[] = []
    for (let i = 0; i < participants.length; i++) {
        for (let j = i + 1; j < participants.length; j++) {
            const a = participants[i].id
            const b = participants[j].id
            const aOwesB = debtMap.get(a)?.get(b) ?? 0
            const bOwesA = debtMap.get(b)?.get(a) ?? 0
            const net = aOwesB - bOwesA
            if (Math.abs(net) < 0.005) continue
            const amount = Math.round(Math.abs(net) * 100) / 100
            settlements.push(
                net > 0
                    ? { debtorId: a, creditorId: b, amount }
                    : { debtorId: b, creditorId: a, amount }
            )
        }
    }
    return settlements
}

// --- Per-expense debt contribution ---

/**
 * How much one expense contributes to the debt `otherId` owes `payerId`.
 * Mirrors computeDebtMap's per-expense rule (lib/expense-shares): zero unless
 * `payerId` paid and `otherId` is someone else with a share — not treated;
 * a coverer's share includes their part of the treat. `usdValue` comes from
 * useSpendData().getUsdValue.
 */
export function expenseDebtContribution(
    exp: Expense,
    payerId: number,
    otherId: number,
    usdValue: number,
    participantCount: number
): number {
    if (String(exp.paidBy.id) !== String(payerId)) return 0
    if (String(otherId) === String(payerId)) return 0
    return (
        expenseShares(exp, usdValue, participantCount).find((s) => String(s.id) === String(otherId))
            ?.share ?? 0
    )
}
