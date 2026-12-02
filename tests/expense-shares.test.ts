/**
 * Tests for the per-expense share rule (lib/expense-shares.ts) — shared treats
 * (00047): treated shares split across the coverers, the payer by default —
 * and that the debt map, the debt proof and the pair-detail contribution all
 * follow it.
 */
import { describe, expect, it } from 'vitest'

import { expenseDebtContribution } from '../lib/debt'
import { expenseBalanceEffects } from '../lib/debt-proof'
import { expenseShares, type ShareExpense } from '../lib/expense-shares'
import { computeDebtMap, type SpendExpense } from '../lib/spend'
import type { Expense } from '../lib/types'

// Runtime truth: BIGINT ids arrive as strings
const ivan = { id: '1' as unknown as number }
const jenny = { id: '2' as unknown as number }
const bob = { id: '3' as unknown as number }
const carol = { id: '4' as unknown as number }
const dave = { id: '5' as unknown as number }
const everyone = [ivan, jenny, bob, carol, dave]

const exp = (o: Partial<ShareExpense> = {}): ShareExpense => ({
    paidBy: ivan,
    isEveryone: false,
    splitBetween: everyone,
    coveredParticipants: [],
    ...o,
})

const shareOf = (e: ShareExpense, who: { id: number }) =>
    expenseShares(e, 100, 5).find((s) => String(s.id) === String(who.id))?.share ?? 0

const spend = (e: ShareExpense): SpendExpense => ({
    currency: 'USD',
    costOriginal: 100,
    costConvertedUsd: 100,
    categorySlug: null,
    localCurrencyReceived: null,
    ...e,
})

describe('expenseShares', () => {
    it('splits evenly with no treats', () => {
        for (const p of everyone) expect(shareOf(exp(), p)).toBeCloseTo(20)
    })

    it('puts a treated share on the payer when nobody is marked covering', () => {
        const e = exp({ coveredParticipants: [carol] })
        expect(shareOf(e, ivan)).toBeCloseTo(40)
        expect(shareOf(e, carol)).toBe(0)
        expect(shareOf(e, jenny)).toBeCloseTo(20)
    })

    it('splits a treated share across the coverers', () => {
        const e = exp({ coveredParticipants: [carol], coveringParticipants: [ivan, jenny] })
        expect(shareOf(e, ivan)).toBeCloseTo(30)
        expect(shareOf(e, jenny)).toBeCloseTo(30)
        expect(shareOf(e, bob)).toBeCloseTo(20)
        expect(shareOf(e, carol)).toBe(0)
    })

    it('lets coverers exclude the payer', () => {
        const e = exp({ coveredParticipants: [carol], coveringParticipants: [jenny, bob] })
        expect(shareOf(e, ivan)).toBeCloseTo(20)
        expect(shareOf(e, jenny)).toBeCloseTo(30)
        expect(shareOf(e, bob)).toBeCloseTo(30)
    })

    it('pools several treated shares across the coverers', () => {
        const e = exp({ coveredParticipants: [carol, dave], coveringParticipants: [jenny, bob] })
        expect(shareOf(e, jenny)).toBeCloseTo(40)
        expect(shareOf(e, bob)).toBeCloseTo(40)
        expect(shareOf(e, ivan)).toBeCloseTo(20)
    })

    it('ignores coverers who are treated or outside the split', () => {
        const e = exp({
            splitBetween: [ivan, jenny, carol],
            coveredParticipants: [carol],
            coveringParticipants: [carol, dave],
        })
        // No valid coverer left → the payer covers
        expect(expenseShares(e, 90, 5).find((s) => s.id === ivan.id)?.share).toBeCloseTo(60)
    })

    it('always sums to the expense value', () => {
        const e = exp({ coveredParticipants: [carol, dave], coveringParticipants: [jenny] })
        const total = expenseShares(e, 100, 5).reduce((a, s) => a + s.share, 0)
        expect(total).toBeCloseTo(100)
    })

    it('divides by the split itself, never a trip headcount that disagrees with it', () => {
        // "Everyone" flagged, but the trip now has 5 people and the split 3
        // (someone left / joined since): the 3 still cover the whole cost
        const e = exp({ isEveryone: true, splitBetween: [ivan, jenny, bob] })
        const shares = expenseShares(e, 90, 5)
        expect(shares.reduce((a, s) => a + s.share, 0)).toBeCloseTo(90)
        expect(shares.find((s) => s.id === jenny.id)?.share).toBeCloseTo(30)
    })

    it('handles an empty split', () => {
        expect(expenseShares(exp({ splitBetween: [] }), 100, 0)).toEqual([])
    })
})

describe('debt follows the shares', () => {
    const e = exp({ coveredParticipants: [carol], coveringParticipants: [ivan, jenny] })

    it('computeDebtMap: coverers owe their share plus the treat, treated owe nothing', () => {
        const { debtMap } = computeDebtMap([spend(e)], 5)
        expect(debtMap.get(jenny.id)?.get(ivan.id)).toBeCloseTo(30)
        expect(debtMap.get(bob.id)?.get(ivan.id)).toBeCloseTo(20)
        expect(debtMap.has(carol.id)).toBe(false)
        expect(debtMap.has(ivan.id)).toBe(false)
    })

    it('expenseBalanceEffects matches the debt map', () => {
        const fx = expenseBalanceEffects(e, ivan.id, 100, 5)
        expect(fx.get('2')).toBeCloseTo(30)
        expect(fx.get('3')).toBeCloseTo(20)
        expect(fx.has('4')).toBe(false)
        expect(expenseBalanceEffects(e, jenny.id, 100, 5).get('1')).toBeCloseTo(-30)
    })

    it('expenseDebtContribution matches the debt map', () => {
        const full = e as unknown as Expense
        expect(expenseDebtContribution(full, ivan.id, jenny.id, 100, 5)).toBeCloseTo(30)
        expect(expenseDebtContribution(full, ivan.id, carol.id, 100, 5)).toBe(0)
        expect(expenseDebtContribution(full, jenny.id, bob.id, 100, 5)).toBe(0)
    })
})

describe('tax refunds (00049): shares split the net cost', () => {
    it('subtracts the refund before splitting', () => {
        const e = exp({ splitBetween: [ivan, jenny], taxRefundUsd: 10 })
        const shares = expenseShares(e, 100, 5)
        expect(shares.find((s) => s.id === ivan.id)?.share).toBeCloseTo(45)
        expect(shares.find((s) => s.id === jenny.id)?.share).toBeCloseTo(45)
    })

    it('treats a null refund (runtime NUMERIC) as none', () => {
        const e = exp({ taxRefundUsd: null })
        expect(shareOf(e, jenny)).toBeCloseTo(20)
    })

    it('never splits below zero', () => {
        const e = exp({ taxRefundUsd: 500 })
        expect(shareOf(e, jenny)).toBe(0)
    })

    it('computeDebtMap owes the net share', () => {
        const e = exp({ splitBetween: [ivan, jenny], taxRefundUsd: 10 })
        const { debtMap } = computeDebtMap([spend(e)], 5)
        expect(debtMap.get(jenny.id)?.get(ivan.id)).toBeCloseTo(45)
    })
})

describe('custom split amounts (00050): own items + an even slice of the rest', () => {
    const own = (who: { id: number }, amount: number) => ({ id: who.id, amount })
    const three = [ivan, jenny, bob]
    const custom = (o: Partial<ShareExpense> = {}) =>
        exp({ splitBetween: three, costOriginal: 100, ...o })
    const shares = (e: ShareExpense, usd = 100) =>
        new Map(expenseShares(e, usd, 5).map((s) => [String(s.id), s.share]))

    it('splits the leftover evenly across EVERYONE, own amounts included', () => {
        const s = shares(custom({ ownAmounts: [own(ivan, 30), own(jenny, 40)] }))
        expect(s.get('1')).toBeCloseTo(40)
        expect(s.get('2')).toBeCloseTo(50)
        expect(s.get('3')).toBeCloseTo(10) // blank: shared only
    })

    it('leaves nothing shared when own amounts add up to the cost', () => {
        const s = shares(custom({ ownAmounts: [own(ivan, 32.5), own(jenny, 27.9), own(bob, 39.6)] }))
        expect(s.get('1')).toBeCloseTo(32.5)
        expect(s.get('2')).toBeCloseTo(27.9)
        expect(s.get('3')).toBeCloseTo(39.6)
    })

    it('with no own amounts is exactly the even split', () => {
        const s = shares(custom({ ownAmounts: [] }))
        for (const p of three) expect(s.get(String(p.id))).toBeCloseTo(100 / 3)
    })

    it('ignores own amounts for people outside the split, and zero/NaN ones', () => {
        const s = shares(custom({ ownAmounts: [own(carol, 50), own(jenny, 0), own(bob, NaN)] }))
        for (const p of three) expect(s.get(String(p.id))).toBeCloseTo(100 / 3)
    })

    it('reads own amounts as a fraction of the expense, so they follow its USD value', () => {
        // ¥10,000 valued at $70: Ivan's ¥4,000 = 40% of it
        const s = shares(custom({ costOriginal: 10000, ownAmounts: [own(ivan, 4000)] }), 70)
        expect(s.get('1')).toBeCloseTo(28 + 14)
        expect(s.get('2')).toBeCloseTo(14)
    })

    it('scales every share by the refund (shares sum to net)', () => {
        const s = shares(
            custom({ splitBetween: [ivan, jenny], costOriginal: 200, ownAmounts: [own(ivan, 120), own(jenny, 80)], taxRefundUsd: 20 }),
            200
        )
        expect(s.get('1')).toBeCloseTo(108)
        expect(s.get('2')).toBeCloseTo(72)
    })

    it('moves a treated person’s whole share (own + shared) to the coverers', () => {
        const e = custom({
            ownAmounts: [own(ivan, 30), own(jenny, 40), own(bob, 20)],
            coveredParticipants: [bob],
        })
        const s = shares(e)
        expect(s.get('1')).toBeCloseTo(30 + 10 / 3 + 20 + 10 / 3)
        expect(s.get('2')).toBeCloseTo(40 + 10 / 3)
        expect(s.has('3')).toBe(false)
    })

    it('never mints money from own amounts over the cost (bad data): they shrink to fit', () => {
        const s = shares(custom({ ownAmounts: [own(ivan, 150), own(jenny, 50)] }))
        expect(s.get('1')).toBeCloseTo(75)
        expect(s.get('2')).toBeCloseTo(25)
        expect(s.get('3')).toBeCloseTo(0)
        expect(Array.from(s.values()).reduce((a, b) => a + b, 0)).toBeCloseTo(100)
    })

    it('computeDebtMap owes the custom share', () => {
        const e = custom({ ownAmounts: [own(ivan, 30), own(jenny, 40)] })
        const { debtMap } = computeDebtMap([spend(e)], 5)
        expect(debtMap.get(jenny.id)?.get(ivan.id)).toBeCloseTo(50)
        expect(debtMap.get(bob.id)?.get(ivan.id)).toBeCloseTo(10)
    })
})

describe('custom split, leftover to the rest (00051): an amount is what that person pays', () => {
    const three = [ivan, jenny, bob]
    const rest = (o: Partial<ShareExpense> = {}) =>
        exp({ splitBetween: three, costOriginal: 100, customLeftover: 'rest', ...o })
    const shares = (e: ShareExpense, usd = 100) =>
        new Map(expenseShares(e, usd, 5).map((s) => [String(s.id), s.share]))

    it('gives typed people exactly their amount; the blank ones split what is left', () => {
        const s = shares(rest({ ownAmounts: [{ id: ivan.id, amount: 30 }, { id: jenny.id, amount: 40 }] }))
        expect(s.get('1')).toBeCloseTo(30)
        expect(s.get('2')).toBeCloseTo(40)
        expect(s.get('3')).toBeCloseTo(30)
    })

    it('splits the rest evenly across several blanks', () => {
        const s = shares(rest({ ownAmounts: [{ id: ivan.id, amount: 40 }] }))
        expect(s.get('1')).toBeCloseTo(40)
        expect(s.get('2')).toBeCloseTo(30)
        expect(s.get('3')).toBeCloseTo(30)
    })

    it('with nobody blank and money left (bad data), spreads it over everyone rather than lose it', () => {
        const s = shares(rest({ ownAmounts: [{ id: ivan.id, amount: 30 }, { id: jenny.id, amount: 30 }, { id: bob.id, amount: 30 }] }))
        const total = Array.from(s.values()).reduce((a, b) => a + b, 0)
        expect(total).toBeCloseTo(100)
        expect(s.get('1')).toBeCloseTo(30 + 10 / 3)
    })

    it('null/missing reads as everyone (how 00050 splits computed)', () => {
        const amounts = [{ id: ivan.id, amount: 30 }, { id: jenny.id, amount: 40 }]
        const legacy = shares(rest({ ownAmounts: amounts, customLeftover: null }))
        expect(legacy.get('1')).toBeCloseTo(40)
        expect(legacy.get('3')).toBeCloseTo(10)
    })

    it('a treated blank person’s rest goes to the coverers; refunds scale it all', () => {
        const s = shares(
            rest({ ownAmounts: [{ id: ivan.id, amount: 30 }, { id: jenny.id, amount: 40 }], coveredParticipants: [bob], taxRefundUsd: 10 })
        )
        expect(s.get('1')).toBeCloseTo((30 + 30) * 0.9) // payer covers Bob's $30
        expect(s.get('2')).toBeCloseTo(40 * 0.9)
        expect(s.has('3')).toBe(false)
    })
})
