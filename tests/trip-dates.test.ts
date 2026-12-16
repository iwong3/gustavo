/**
 * Ongoing trips (no end date) — lib/trip-dates.ts. These decide which trips
 * leave the trips-list sections and the departures board, which have no
 * "Day X of Y", and which ongoing trip the ticket card / home button lists first.
 */
import { describe, expect, it } from 'vitest'

import { isDatedTrip, isOngoingTrip, sortOngoingTrips, tripLengthDays } from '../lib/trip-dates'

describe('isOngoingTrip / isDatedTrip', () => {
    it('a null end date is ongoing, a date is not', () => {
        expect(isOngoingTrip({ endDate: null })).toBe(true)
        expect(isOngoingTrip({ endDate: '2026-12-22' })).toBe(false)
        expect(isDatedTrip({ endDate: null })).toBe(false)
        expect(isDatedTrip({ endDate: '2026-12-22' })).toBe(true)
    })
})

describe('tripLengthDays', () => {
    it('counts start and end inclusively', () => {
        expect(tripLengthDays({ startDate: '2026-12-12', endDate: '2026-12-22' })).toBe(11)
        expect(tripLengthDays({ startDate: '2026-12-12', endDate: '2026-12-12' })).toBe(1)
    })

    it('spans a DST change without losing a day', () => {
        // US DST starts Mar 8 2026 — a 23-hour day
        expect(tripLengthDays({ startDate: '2026-03-07', endDate: '2026-03-09' })).toBe(3)
    })

    it('is null for an ongoing trip', () => {
        expect(tripLengthDays({ startDate: '2025-03-01', endDate: null })).toBeNull()
    })
})

describe('sortOngoingTrips', () => {
    const t = (name: string, startDate: string, reportedAt: string | null) => ({
        name,
        startDate,
        stats: {
            expenseCount: 1,
            totalSpendUsd: 0,
            yourTodayUsd: 0,
            yourShareUsd: 0,
            yourNetUsd: 0,
            isSettled: true,
            latestExpense: reportedAt ? { name: 'x', byFirstName: null, reportedAt } : null,
        },
    })

    it('most recently used first, then latest start', () => {
        const bay = t('Bay', '2025-03-01', '2026-12-13T19:00:00Z')
        const nj = t('NJ', '2025-11-20', '2026-11-25T01:00:00Z')
        const fresh = t('Fresh', '2026-12-01', null)
        const old = t('Old', '2024-01-01', null)
        expect(sortOngoingTrips([old, nj, fresh, bay]).map((x) => x.name)).toEqual(['Bay', 'NJ', 'Fresh', 'Old'])
    })

    it('does not mutate its input', () => {
        const list = [t('A', '2025-01-01', null), t('B', '2026-01-01', null)]
        sortOngoingTrips(list)
        expect(list.map((x) => x.name)).toEqual(['A', 'B'])
    })
})
