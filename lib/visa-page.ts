// The visa page on Home (components/home/visa-page-card.tsx): one stamp per
// trip day that has expenses. Leaf file — no component imports.

import { computeBlendedRates, getExpenseUsdValue } from './spend'
import type { Expense } from './types'

/** Left out of a day's spend: money changing hands isn't spending, and a
 *  stay booked on day 1 would dwarf every other day. */
const SKIP_SLUGS = new Set(['currency_exchange'])
const SKIP_NAMES = new Set(['lodging'])

export type VisaCity = {
    /** The trip location ("Tokyo"); '' for expenses without one. */
    name: string
    usd: number
    /** Where the most was spent in that city that day — the place, else the
     *  expense's own name. */
    topSpot: string
}

export type VisaDay = {
    /** 1-based day of the trip. */
    day: number
    date: string
    /** Cities with spend that day, in the order they were first logged. */
    cities: VisaCity[]
}

export type VisaPage = {
    days: VisaDay[]
    /** More than one location across the trip: stamps name the city.
     *  Otherwise they name the day's top spot (every stamp saying TOKYO
     *  would be dull). */
    multiCity: boolean
    /** Each named city's ink slot (0, 1, 2…), by first appearance. */
    cityOrder: Map<string, number>
}

const addDays = (iso: string, n: number) => {
    const d = new Date(iso + 'T00:00:00')
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const dayCount = (start: string, end: string) =>
    Math.max(1, Math.round((new Date(end + 'T00:00:00').getTime() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1)

export function buildVisaPage(expenses: Expense[], startDate: string, endDate: string): VisaPage {
    const rates = computeBlendedRates(expenses)
    // Creation order (ids are BIGINT strings at runtime — compare as numbers)
    const ordered = [...expenses].sort((a, b) => Number(a.id) - Number(b.id))

    type Acc = { usd: number; spots: Map<string, number> }
    const byDate = new Map<string, Map<string, Acc>>()
    const cityOrder = new Map<string, number>()
    for (const e of ordered) {
        if (e.date < startDate || e.date > endDate) continue
        if (e.categorySlug && SKIP_SLUGS.has(e.categorySlug)) continue
        if (e.categoryName && SKIP_NAMES.has(e.categoryName.toLowerCase())) continue
        const usd = getExpenseUsdValue(e, rates)
        if (!Number.isFinite(usd) || usd <= 0) continue
        const city = e.locationName?.trim() ?? ''
        if (city && !cityOrder.has(city)) cityOrder.set(city, cityOrder.size)
        const day = byDate.get(e.date) ?? new Map<string, Acc>()
        byDate.set(e.date, day)
        const acc = day.get(city) ?? { usd: 0, spots: new Map<string, number>() }
        day.set(city, acc)
        acc.usd += usd
        const spot = e.place?.name || e.name
        acc.spots.set(spot, (acc.spots.get(spot) ?? 0) + usd)
    }

    const days: VisaDay[] = []
    const total = dayCount(startDate, endDate)
    for (let i = 0; i < total; i++) {
        const date = addDays(startDate, i)
        const cities = Array.from(byDate.get(date) ?? new Map<string, Acc>()).map(([name, acc]) => ({
            name,
            usd: acc.usd,
            topSpot: Array.from(acc.spots).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '',
        }))
        days.push({ day: i + 1, date, cities })
    }
    return { days, multiCity: cityOrder.size > 1, cityOrder }
}
