// The passport on Home (components/home/passport-card.tsx): a stamp per
// finished trip, latest first. Leaf file — no component imports.

import { getCountry } from './countries'
import { inkForCountry, STAMP_INKS } from './stamp-inks'
import type { TripSummary } from './types'

export type PassportStamp = {
    slug: string
    /** The trip's name, stamp-style: uppercase, trailing year dropped. */
    place: string
    /** "DEC 4–13 ’26", "JUN 28–JUL 3 ’26"; across a new year, the end's year. */
    dates: string
    /** What you spent, else the trip's length ("6 DAYS"). */
    stat: string
    ink: string
    /** Emoji flags of the trip's countries, in order. */
    flags: string[]
}

export type Passport = {
    stamps: PassportStamp[]
    trips: number
    countries: number
    /** Your spend across them all. */
    totalUsd: number
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

const parts = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return { y, m, d, yy: `’${String(y).slice(-2)}` }
}

export function stampDates(start: string, end: string): string {
    const a = parts(start)
    const b = parts(end)
    if (a.y !== b.y || a.m !== b.m) return `${MONTHS[a.m - 1]} ${a.d}–${MONTHS[b.m - 1]} ${b.d} ${b.yy}`
    if (a.d === b.d) return `${MONTHS[a.m - 1]} ${a.d} ${a.yy}`
    return `${MONTHS[a.m - 1]} ${a.d}–${b.d} ${b.yy}`
}

const stampPlace = (name: string) =>
    name
        .trim()
        .toUpperCase()
        .replace(/[\s,–-]*(?:(?:19|20)\d{2}|['’`]\d{2})$/, '')
        .trim() || name.toUpperCase()

const tripDays = (start: string, end: string) =>
    Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1

export const usdWhole = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`

/** Finished trips you were on (ended before `today`), latest first. */
export function buildPassport(trips: TripSummary[], today: string): Passport {
    const done = trips
        .filter((t): t is TripSummary & { endDate: string } => t.userRole !== null && t.endDate != null && t.endDate < today)
        .sort((a, b) => b.endDate.localeCompare(a.endDate))
    const countries = new Set<string>()
    let totalUsd = 0
    const stamps = done.map((t, i) => {
        t.countries.forEach((c) => countries.add(c))
        const spent = Number(t.stats?.yourShareUsd)
        const hasSpend = Number.isFinite(spent) && spent > 0
        if (hasSpend) totalUsd += spent
        const days = tripDays(t.startDate, t.endDate)
        return {
            slug: t.slug,
            place: stampPlace(t.name),
            dates: stampDates(t.startDate, t.endDate),
            stat: hasSpend ? usdWhole(spent) : `${days} DAY${days === 1 ? '' : 'S'}`,
            ink: t.countries[0] ? inkForCountry(t.countries[0]) : STAMP_INKS[i % STAMP_INKS.length],
            flags: t.countries.flatMap((c) => getCountry(c)?.flag ?? []),
        }
    })
    return { stamps, trips: done.length, countries: countries.size, totalUsd }
}

/**
 * The holder's passport number, perforated down the page edge: their
 * initials, then six digits hashed from their email — stable, and theirs
 * alone, like a real passport number. Null until the session has loaded.
 */
export function passportNumber(name: string | null | undefined, email: string | null | undefined): string | null {
    if (!email) return null
    const initials =
        (name ?? '')
            .trim()
            .split(/\s+/)
            .filter(Boolean)
            .map((w) => w[0])
            .filter((c) => /[a-z]/i.test(c))
            .slice(0, 2)
            .join('')
            .toUpperCase() || email[0].toUpperCase()
    // FNV-1a over the email
    let h = 0x811c9dc5
    for (const ch of email.toLowerCase()) {
        h ^= ch.charCodeAt(0)
        h = Math.imul(h, 0x01000193) >>> 0
    }
    return `${initials}${String(h % 1_000_000).padStart(6, '0')}`
}
