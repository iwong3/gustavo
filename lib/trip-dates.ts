/**
 * Ongoing trips — a trip with no end date (`trips.end_date IS NULL`), e.g. a
 * standing "Bay Area Eats" log of meals out. It is never upcoming/travelling/
 * complete: the trips list leaves it out of its sections (it lives behind the
 * ticket button instead), the departures board skips it, and day-of-trip
 * labels ("Day 3 of 10") don't apply.
 *
 * Leaf module: types only from lib/types, no component imports.
 */

import type { TripSummary } from '@/lib/types'

type HasEndDate = { endDate: string | null }

/** True for a trip with no end date. */
export function isOngoingTrip(trip: HasEndDate): boolean {
    return trip.endDate == null
}

/** Type guard for the dated (normal) trips — narrows `endDate` to a string. */
export function isDatedTrip<T extends HasEndDate>(trip: T): trip is T & { endDate: string } {
    return trip.endDate != null
}

/**
 * Trip length in days (start → end, inclusive), or null for an ongoing trip,
 * which has no "Day X of Y". Dates are YYYY-MM-DD.
 */
export function tripLengthDays(trip: { startDate: string; endDate: string | null }): number | null {
    if (trip.endDate == null) return null
    const ms = new Date(trip.endDate + 'T00:00:00').getTime() - new Date(trip.startDate + 'T00:00:00').getTime()
    return Math.max(1, Math.round(ms / 86400000) + 1)
}

/** Ongoing trips, most recently used first: latest expense added, then the
 *  latest start. ISO timestamps compare as strings. */
export function sortOngoingTrips<T extends Pick<TripSummary, 'startDate' | 'stats'>>(trips: T[]): T[] {
    const lastUsed = (t: T) => t.stats?.latestExpense?.reportedAt ?? ''
    return [...trips].sort(
        (a, b) => lastUsed(b).localeCompare(lastUsed(a)) || b.startDate.localeCompare(a.startDate)
    )
}
