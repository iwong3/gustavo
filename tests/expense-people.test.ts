/**
 * Tests for resolving an expense's people (lib/expense-people.ts): payer,
 * split and covered must only ever be people on the trip. The old code
 * matched first names across every user in the app, so a same-named user
 * anywhere could join a split or become the payer.
 */
import { describe, expect, it } from 'vitest'

import {
    effectiveCovered,
    effectiveOwnAmounts,
    ExpensePeopleError,
    parseCustomLeftover,
    resolveExpensePeople,
    validateOwnAmounts,
    type RosterEntry,
} from '../lib/expense-people'

const roster: RosterEntry[] = [
    { id: '1', firstName: 'Ivan', active: true },
    { id: '2', firstName: 'Jenny', active: true },
    { id: '3', firstName: 'Alex', active: true },
    { id: '4', firstName: 'Alex', active: true },
    { id: '5', firstName: 'Marco', active: false }, // left the trip
]

describe('resolveExpensePeople — ids (the current form)', () => {
    it('keeps ids that are on the trip, as strings', () => {
        const r = resolveExpensePeople(roster, {
            paid_by_id: 1,
            split_between_ids: ['1', 3, '4'],
            covered_participant_ids: ['4'],
        })
        expect(r.payerId).toBe('1')
        expect(r.participantIds).toEqual(['1', '3', '4'])
        expect(Array.from(r.coveredIds!)).toEqual(['4'])
    })

    it('tells two people with the same first name apart', () => {
        const r = resolveExpensePeople(roster, { split_between_ids: ['3'], covered_participant_ids: ['3'] })
        expect(r.participantIds).toEqual(['3'])
        expect(Array.from(r.coveredIds!)).toEqual(['3'])
    })

    it('rejects anyone not on the trip', () => {
        expect(() => resolveExpensePeople(roster, { paid_by_id: '99' })).toThrow(ExpensePeopleError)
        expect(() => resolveExpensePeople(roster, { split_between_ids: ['1', '99'] })).toThrow(ExpensePeopleError)
        expect(() =>
            resolveExpensePeople(roster, { split_between_ids: ['1'], covered_participant_ids: ['99'] })
        ).toThrow(ExpensePeopleError)
    })

    it('"Everyone" means everyone still on the trip', () => {
        const r = resolveExpensePeople(roster, { split_everyone: true })
        expect(r.participantIds).toEqual(['1', '2', '3', '4'])
    })

    it('rejects an empty split', () => {
        expect(() => resolveExpensePeople(roster, { split_between_ids: [] })).toThrow(ExpensePeopleError)
    })

    it('re-sending the split with nobody covered clears the covered list', () => {
        const r = resolveExpensePeople(roster, { split_between_ids: ['1', '2'] })
        expect(r.coveredIds!.size).toBe(0)
    })

    it('leaves people alone when the body names none (a name-only edit)', () => {
        const r = resolveExpensePeople(roster, {})
        expect(r).toEqual({})
    })
})

describe('resolveExpensePeople — first names (older cached clients)', () => {
    it('matches names against this trip only', () => {
        const r = resolveExpensePeople(roster, {
            paid_by: 'Ivan',
            split_between: ['Ivan', 'Jenny'],
            covered_participants: ['Jenny'],
        })
        expect(r.payerId).toBe('1')
        expect(r.participantIds).toEqual(['1', '2'])
        expect(Array.from(r.coveredIds!)).toEqual(['2'])
    })

    it('keeps the legacy ["Everyone"] split', () => {
        const r = resolveExpensePeople(roster, { split_between: ['Everyone'] })
        expect(r.participantIds).toEqual(['1', '2', '3', '4'])
    })

    it('refuses to guess between two people with the same first name', () => {
        expect(() => resolveExpensePeople(roster, { paid_by: 'Alex' })).toThrow(/Two people on this trip are named Alex/)
        expect(() => resolveExpensePeople(roster, { split_between: ['Ivan', 'Alex'] })).toThrow(ExpensePeopleError)
    })

    it('rejects names that are not on the trip', () => {
        expect(() => resolveExpensePeople(roster, { split_between: ['Ivan', 'Zoe'] })).toThrow(ExpensePeopleError)
    })
})

describe('effectiveCovered', () => {
    it('drops anyone not in the split, and the payer', () => {
        const covered = effectiveCovered(new Set(['1', '2', '4']), ['1', '2', '3'], '1')
        expect(Array.from(covered)).toEqual(['2'])
    })
})

describe('custom split own amounts (00050)', () => {
    it('leaves ownAmounts unset when the body omits them (older clients keep what is stored)', () => {
        const r = resolveExpensePeople(roster, { split_between_ids: ['1', '2'] })
        expect(r.ownAmounts).toBeUndefined()
    })

    it('null or [] clears them', () => {
        expect(resolveExpensePeople(roster, { own_amounts: null }).ownAmounts?.size).toBe(0)
        expect(resolveExpensePeople(roster, { own_amounts: [] }).ownAmounts?.size).toBe(0)
    })

    it('keeps whole cents, drops zeros, and rejects strangers and negatives', () => {
        const r = resolveExpensePeople(roster, {
            own_amounts: [
                { id: 1, amount: 30.004 },
                { id: '2', amount: 0 },
            ],
        })
        expect(Array.from(r.ownAmounts!)).toEqual([['1', 30]])
        expect(() => resolveExpensePeople(roster, { own_amounts: [{ id: '99', amount: 5 }] })).toThrow(
            ExpensePeopleError
        )
        expect(() => resolveExpensePeople(roster, { own_amounts: [{ id: '1', amount: -5 }] })).toThrow(
            ExpensePeopleError
        )
    })

    it('only counts people in the split', () => {
        const own = new Map([
            ['1', 10],
            ['3', 20],
        ])
        expect(Array.from(effectiveOwnAmounts(own, ['1', '2']))).toEqual([['1', 10]])
    })

    it('validates against the cost in cents: equal is fine, a cent over is not', () => {
        const usd = { currency: 'USD', isExchange: false }
        const own = new Map([
            ['1', 0.1],
            ['2', 0.2],
        ])
        expect(() => validateOwnAmounts(own, { ...usd, cost: 0.3 })).not.toThrow()
        expect(() => validateOwnAmounts(own, { ...usd, cost: 0.29 })).toThrow(/more than the \$0\.29 cost/)
    })

    it('is USD-only and never on a currency exchange', () => {
        const own = new Map([['1', 10]])
        expect(() => validateOwnAmounts(own, { cost: 100, currency: 'JPY', isExchange: false })).toThrow(
            /USD/
        )
        expect(() => validateOwnAmounts(own, { cost: 100, currency: 'USD', isExchange: true })).toThrow(
            ExpensePeopleError
        )
        expect(() => validateOwnAmounts(new Map(), { cost: 100, currency: 'JPY', isExchange: false })).not.toThrow()
    })
})

describe('custom split leftover rule (00051)', () => {
    const usd = { cost: 100, currency: 'USD', isExchange: false }
    const amounts = (...pairs: [string, number][]) => new Map(pairs)

    it('parses custom_leftover: missing keeps, null clears, junk is refused', () => {
        expect(parseCustomLeftover(undefined)).toBeUndefined()
        expect(parseCustomLeftover(null)).toBeNull()
        expect(parseCustomLeftover('rest')).toBe('rest')
        expect(parseCustomLeftover('everyone')).toBe('everyone')
        expect(() => parseCustomLeftover('half')).toThrow(ExpensePeopleError)
    })

    it("'rest' with someone blank: less than the cost is fine (they take the rest)", () => {
        expect(() =>
            validateOwnAmounts(amounts(['1', 30], ['2', 40]), { ...usd, leftover: 'rest', participantIds: ['1', '2', '3'] })
        ).not.toThrow()
    })

    it("'rest' with everyone typed: must add up to the cost exactly", () => {
        const all = { ...usd, leftover: 'rest' as const, participantIds: ['1', '2', '3'] }
        expect(() => validateOwnAmounts(amounts(['1', 30], ['2', 40], ['3', 29.99]), all)).toThrow(/but the cost is \$100\.00/)
        expect(() => validateOwnAmounts(amounts(['1', 30], ['2', 40], ['3', 30]), all)).not.toThrow()
    })

    it("'everyone' with everyone typed: less is fine (the rest is shared)", () => {
        expect(() =>
            validateOwnAmounts(amounts(['1', 30], ['2', 40], ['3', 10]), {
                ...usd,
                leftover: 'everyone',
                participantIds: ['1', '2', '3'],
            })
        ).not.toThrow()
    })
})
