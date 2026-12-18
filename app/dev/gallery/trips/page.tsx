'use client'

/** Gallery specimens for the boarding-pass trip cards — every state + edge cases. */
import { Box } from '@mui/material'

import { useEffect } from 'react'

import BoardingPass from 'components/boarding-pass'
import SidePager from 'components/side-pager/side-pager'
import { TripsListHeaderControls } from 'components/trips-page/trips-list-header-controls'
import { useTripsSideStore } from 'components/trips-page/trips-side-store'
import type { TripSummary } from '@/lib/types'
import { BoardingPassSkeleton } from 'components/skeleton/trip-skeletons'
import DeparturesBoard from 'components/departures-board'
import { TripsMap } from 'components/trips-map'
import type { TripMapCity, TripMapSummary } from '@/lib/trip-map'

import { GALLERY_TODAY, asId, makePassTrip, makeTripStats } from '../fixtures'
import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'

// Where-we've-been map fixtures — a spread of real cities so the projection,
// dots, and land outlines can be eyeballed without auth or a populated DB.
const mapCity = (
    city: string,
    countryCode: string,
    lat: number,
    lng: number,
    spend: number,
    tripIds: string[]
): TripMapCity => ({
    key: `${countryCode}|${city.toLowerCase()}`,
    city,
    countryCode,
    lat,
    lng,
    totalSpendUsd: spend,
    // Japan in yen alongside USD; elsewhere USD only
    totalSpendLocal: countryCode === 'JP' ? { JPY: spend * 150 } : ({} as Record<string, number>),
    unconverted: false,
    placeCount: 1,
    trips: tripIds.map((id) => ({
        id,
        name: `Trip ${id}`,
        slug: `trip-${id}`,
        startDate: `2025-0${(Number(id) % 9) + 1}-03`,
        endDate: `2025-0${(Number(id) % 9) + 1}-12`,
        spendUsd: Math.round(spend / tripIds.length),
        spendLocal: countryCode === 'JP' ? { JPY: Math.round((spend * 150) / tripIds.length) } : ({} as Record<string, number>),
        unconverted: false,
    })),
})

const tripMapCities: TripMapCity[] = [
    mapCity('Tokyo', 'JP', 35.68, 139.76, 1240, ['1', '2']),
    mapCity('Osaka', 'JP', 34.69, 135.5, 620, ['2']),
    mapCity('Kyoto', 'JP', 35.01, 135.77, 410, ['2']),
    mapCity('Seoul', 'KR', 37.57, 126.98, 530, ['3']),
    mapCity('Taipei', 'TW', 25.03, 121.57, 380, ['4']),
    mapCity('Bangkok', 'TH', 13.75, 100.5, 470, ['5']),
    mapCity('Chiang Mai', 'TH', 18.79, 98.98, 210, ['5']),
    mapCity('Singapore', 'SG', 1.35, 103.82, 640, ['5']),
    mapCity('Bali', 'ID', -8.65, 115.22, 350, ['5']),
    mapCity('Sydney', 'AU', -33.87, 151.21, 720, ['6']),
    mapCity('Paris', 'FR', 48.86, 2.35, 980, ['7']),
    mapCity('Lisbon', 'PT', 38.72, -9.14, 430, ['7']),
    mapCity('London', 'GB', 51.51, -0.13, 810, ['7']),
    mapCity('New York', 'US', 40.71, -74.01, 1120, ['8']),
    mapCity('Mexico City', 'MX', 19.43, -99.13, 360, ['8']),
]

// Finer than cities — individual venues (some cities have several) so the
// Cities/Places toggle visibly changes the dot set.
const tripMapPlaces: TripMapCity[] = [
    mapCity('Ichiran Shibuya', 'JP', 35.661, 139.7, 620, ['1', '2']),
    mapCity('Uobei Sushi', 'JP', 35.682, 139.77, 380, ['2']),
    mapCity('Tsukiji Outer Market', 'JP', 35.665, 139.77, 240, ['2']),
    mapCity('Dotonbori Kukuru', 'JP', 34.669, 135.501, 360, ['2']),
    mapCity('Osaka Ramen Bar', 'JP', 34.702, 135.496, 260, ['2']),
    mapCity('Nishiki Market', 'JP', 35.005, 135.765, 410, ['2']),
    mapCity('Myeongdong Kyoja', 'KR', 37.563, 126.985, 530, ['3']),
    mapCity('Din Tai Fung 101', 'TW', 25.033, 121.564, 380, ['4']),
    mapCity('Raan Jay Fai', 'TH', 13.752, 100.506, 300, ['5']),
    mapCity('Thipsamai', 'TH', 13.751, 100.502, 170, ['5']),
    mapCity('Khao Soi Nimman', 'TH', 18.796, 98.967, 210, ['5']),
    mapCity('Maxwell Food Centre', 'SG', 1.28, 103.844, 640, ['5']),
    mapCity('Warung Bali', 'ID', -8.65, 115.216, 350, ['5']),
    mapCity('Opera Cafe', 'FR', 48.871, 2.331, 560, ['7']),
    mapCity('Le Comptoir', 'FR', 48.851, 2.339, 420, ['7']),
    mapCity('Time Out Market', 'PT', 38.707, -9.146, 430, ['7']),
    mapCity('Borough Market', 'GB', 51.505, -0.091, 810, ['7']),
    mapCity('Katz Deli', 'US', 40.722, -73.987, 720, ['8']),
    mapCity('Joe Pizza', 'US', 40.73, -74.002, 400, ['8']),
    mapCity('El Moro Churreria', 'MX', 19.427, -99.14, 360, ['8']),
]

const tripMapSummary: TripMapSummary = {
    cityCount: tripMapCities.length,
    placeCount: tripMapPlaces.length,
    countryCount: new Set(tripMapCities.map((c) => c.countryCode)).size,
    tripCount: new Set(tripMapCities.flatMap((c) => c.trips.map((t) => t.id))).size,
}

const EMPTY_MAP_SUMMARY: TripMapSummary = { cityCount: 0, placeCount: 0, countryCount: 0, tripCount: 0 }

// GALLERY_TODAY is 2026-07-14; the base fixture trip runs Jul 2–11 (complete).

const travelling = makePassTrip({
    name: 'Japan ’26',
    startDate: '2026-07-11',
    endDate: '2026-07-19',
})

const travellingOwing = makePassTrip({
    name: 'Osaka Detour',
    startDate: '2026-07-12',
    endDate: '2026-07-16',
    countries: ['JP', 'KR'],
    stats: makeTripStats({
        yourNetUsd: -41.5,
        yourTodayUsd: 0,
        latestExpense: { name: 'Karaoke night', byFirstName: 'Marco', reportedAt: '2026-07-13T22:10:00Z' },
    }),
})

// Mirrors the real Japan card: 14 days, mid-trip, a crowded passenger row,
// a cross-month date range, and a large group total.
const travellingFull = makePassTrip({
    name: 'Japan 2026',
    startDate: '2026-07-08',
    endDate: '2026-07-21',
    participants: [
        ...makePassTrip().participants,
        { ...makePassTrip().participants[1], id: asId('9101'), firstName: 'Ana', initials: 'AM', iconColor: '#4aa3f0' },
        { ...makePassTrip().participants[2], id: asId('9102'), firstName: 'Lily', initials: 'LI', iconColor: '#e08a94' },
    ],
    stats: makeTripStats({
        totalSpendUsd: 24645,
        yourShareUsd: 4102,
        yourTodayUsd: 0,
        yourNetUsd: -497.63,
        latestExpense: { name: 'Mitarashi Dango', byFirstName: 'Ivan', reportedAt: '2026-07-14T06:00:00Z' },
    }),
})

// Past the segment cap — collapses to a single filled track.
const travellingLong = makePassTrip({
    name: 'Gap Year',
    startDate: '2026-06-01',
    endDate: '2026-08-15',
})

const travellingEmpty = makePassTrip({
    name: 'Long Haul',
    startDate: '2026-06-20',
    endDate: '2026-07-20', // 31 days — the most that still get one segment each
    stats: makeTripStats({
        expenseCount: 0,
        totalSpendUsd: 0,
        yourTodayUsd: 0,
        yourShareUsd: 0,
        yourNetUsd: 0,
        isSettled: true,
        latestExpense: null,
    }),
})

const upcoming = makePassTrip({
    name: 'SE Asia ’26',
    startDate: '2026-09-03',
    endDate: '2026-09-17',
    countries: ['TH', 'VN'],
    stats: makeTripStats({
        expenseCount: 2,
        totalSpendUsd: 890,
        yourTodayUsd: 0,
        yourNetUsd: 0,
        latestExpense: { name: 'Bangkok flights', byFirstName: 'Ivan', reportedAt: '2026-07-12T10:00:00Z' },
    }),
})

const upcomingTomorrow = makePassTrip({
    name: 'Weekend Escape',
    startDate: '2026-07-15',
    endDate: '2026-07-17',
    countries: ['MX'],
    stats: makeTripStats({
        expenseCount: 0,
        totalSpendUsd: 0,
        yourTodayUsd: 0,
        yourNetUsd: 0,
        latestExpense: null,
    }),
})

const completeSettled = makePassTrip({
    name: 'Kyoto ’25',
    startDate: '2025-11-02',
    endDate: '2025-11-09',
    stats: makeTripStats({
        expenseCount: 42,
        totalSpendUsd: 2340,
        yourShareUsd: 1105,
        yourNetUsd: 0,
        isSettled: true,
    }),
})

const completeOwing = makePassTrip({
    name: 'SE Asia ’24',
    startDate: '2024-03-08',
    endDate: '2024-03-19',
    countries: ['TH', 'VN'],
    stats: makeTripStats({
        expenseCount: 18,
        totalSpendUsd: 1082,
        yourShareUsd: 312,
        yourNetUsd: -12,
        isSettled: false,
    }),
})

const completeOwed = makePassTrip({
    name: 'Taipei ’26',
    startDate: '2026-03-20',
    endDate: '2026-03-24',
    countries: ['TW'],
    stats: makeTripStats({
        expenseCount: 23,
        totalSpendUsd: 1760,
        yourShareUsd: 440,
        yourNetUsd: 45,
        isSettled: false,
        latestExpense: { name: 'Night market', byFirstName: 'Jenny', reportedAt: '2026-03-24T20:00:00Z' },
    }),
})

// Three countries incl. Norway — reproduces the "only 2 stamps" cap bug.
const completeScandinavia = makePassTrip({
    name: 'Scandinavia ’25',
    startDate: '2025-06-01',
    endDate: '2025-06-14',
    countries: ['SE', 'NO', 'DK'],
    stats: makeTripStats({
        expenseCount: 31,
        totalSpendUsd: 2980,
        yourShareUsd: 720,
        yourNetUsd: 18,
        isSettled: false,
    }),
})

const noStats = makePassTrip({
    name: 'No Stats (slug fetch)',
    startDate: '2026-07-11',
    endDate: '2026-07-19',
    stats: undefined,
})

// Departures board (home Trips launcher). Mixed states so the flap cycles through
// all three statuses; ordering is handled inside the component (current first).
const boardTrips = [
    makePassTrip({ name: 'Osaka Detour', startDate: '2026-07-12', endDate: '2026-07-16' }), // travelling
    makePassTrip({ name: 'SE Asia ’26', startDate: '2026-09-03', endDate: '2026-09-17' }), // upcoming
    makePassTrip({ name: 'Kyoto ’25', startDate: '2025-11-02', endDate: '2025-11-09' }), // complete
    makePassTrip({ name: 'Lisbon ’25', startDate: '2025-05-01', endDate: '2025-05-10' }), // complete
]

// Long name (auto-truncated to "SE ASIA") spanning the new year (cross-year range).
const boardLongName = makePassTrip({
    name: 'SE Asia Christmas ’26',
    startDate: '2026-12-20',
    endDate: '2027-01-03',
})

// Ongoing trips (no end date) — the trips page's Ongoing side
const ongoingEats = makePassTrip({
    name: 'Bay Area Eats',
    startDate: '2025-03-01',
    endDate: null,
    stats: makeTripStats({
        expenseCount: 38,
        latestExpense: { name: 'Tartine', byFirstName: 'Ivan', reportedAt: '2026-07-12T19:30:00Z' },
    }),
})
const ongoingNj = makePassTrip({
    name: 'NJ Eats',
    startDate: '2025-11-20',
    endDate: null,
    stats: makeTripStats({ expenseCount: 1, latestExpense: null }),
})
const ongoingViewOnly = makePassTrip({
    name: 'Jenny’s Coffee Log — every café in the city, ranked',
    startDate: '2026-01-04',
    endDate: null,
    userRole: null, // a public trip you can see but not add to
})

// The width the board renders at on the home page (content minus its padding).
const HOME_WIDTH = 326

/** The trips page's two sides with the header's map button + switch, in a
 *  mock header and scroller. Swipe on a touch screen, or tap the switch. */
function SidesHarness() {
    const setHasOngoing = useTripsSideStore((st) => st.setHasOngoing)
    useEffect(() => setHasOngoing(true), [setHasOngoing])
    const section = (title: string, list: TripSummary[]) => (
        <>
            <Box sx={{ fontSize: 24, fontFamily: 'var(--font-serif)', marginBottom: 2 }}>{title}</Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, marginBottom: 2 }}>
                {list.map((t) => (
                    <BoardingPass key={t.id} trip={t} todayIso={GALLERY_TODAY} />
                ))}
            </Box>
        </>
    )
    return (
        <Box sx={{ border: '2px solid #090401', borderRadius: 3, overflow: 'hidden', background: '#fefae0' }}>
            <Box sx={{ height: 56, display: 'flex', alignItems: 'center', paddingX: 2, borderBottom: '1px dashed #b9ab8a' }}>
                <Box sx={{ flex: 1 }} />
                <TripsListHeaderControls />
            </Box>
            <Box id="main-scroll" sx={{ height: 620, overflowY: 'auto' }}>
                <Box sx={{ display: 'flex', flexDirection: 'column', paddingX: 4, paddingTop: '16px' }}>
                    <SidePager
                        store={useTripsSideStore}
                        sides={['trips', 'ongoing']}
                        pages={[
                            <>
                                {section('Now Travelling', [travelling])}
                                {section('Upcoming Trips', [upcoming])}
                                {section('Past Trips', [completeSettled, completeOwing])}
                            </>,
                            <>
                                {section('Ongoing Trips', [ongoingEats, ongoingNj])}
                                {section('Other Ongoing Trips', [ongoingViewOnly])}
                            </>,
                        ]}
                        padX={4}
                        topGap={16}
                        gap={0}
                    />
                </Box>
            </Box>
        </Box>
    )
}

export default function TripsGallery() {
    return (
        <GalleryPage title="Trips">
            <SpecimenGroup title="Trips page — Trips | Ongoing sides">
                <Specimen label="the header's map button + switch; swipe or tap to change sides" width={390}>
                    <SidesHarness />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Departures board — home Trips launcher">
                <Specimen label="cycles current → upcoming → past (live animation)" width={HOME_WIDTH}>
                    <DeparturesBoard trips={boardTrips} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="single trip — no cycle, no dots" width={HOME_WIDTH}>
                    <DeparturesBoard trips={[boardTrips[1]]} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="past trips only" width={HOME_WIDTH}>
                    <DeparturesBoard
                        trips={[boardTrips[2], boardTrips[3]]}
                        todayIso={GALLERY_TODAY}
                    />
                </Specimen>
                <Specimen label="long name truncated · cross-year range" width={HOME_WIDTH}>
                    <DeparturesBoard trips={[boardLongName]} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Ongoing — the trips page's Ongoing side">
                <Specimen label="since Mar ’25 · 38 expenses · latest activity">
                    <BoardingPass trip={ongoingEats} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="one expense · nothing logged since">
                    <BoardingPass trip={ongoingNj} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="someone else's public log · long name">
                    <BoardingPass trip={ongoingViewOnly} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Now travelling">
                <Specimen label="day 4 of 9 · you're owed · fresh activity">
                    <BoardingPass trip={travelling} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="you owe · $0 today · two countries">
                    <BoardingPass trip={travellingOwing} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="day 7 of 14 · six passengers · you owe">
                    <BoardingPass trip={travellingFull} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="31-day trip (max segments) · no expenses yet">
                    <BoardingPass trip={travellingEmpty} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="76-day trip (single track)">
                    <BoardingPass trip={travellingLong} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Upcoming">
                <Specimen label="pre-trip spend + planning activity">
                    <BoardingPass trip={upcoming} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="departs tomorrow · nothing logged">
                    <BoardingPass trip={upcomingTomorrow} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Trip complete">
                <Specimen label="settled · entry stamp">
                    <BoardingPass trip={completeSettled} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="you owe $12 · two entry stamps">
                    <BoardingPass trip={completeOwing} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="you're owed $45">
                    <BoardingPass trip={completeOwed} todayIso={GALLERY_TODAY} />
                </Specimen>
                <Specimen label="three countries incl. Norway · all three stamps">
                    <BoardingPass trip={completeScandinavia} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Edge cases">
                <Specimen label="stats missing — body only, no stub">
                    <BoardingPass trip={noStats} todayIso={GALLERY_TODAY} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Loading skeleton">
                <Specimen label="shown on the trips list while trips load">
                    <BoardingPassSkeleton />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Your Trip Map — Cities/Places toggle, fit-to-dots">
                <Specimen label="15 cities / 20 places · toggle top-right">
                    <Box sx={{ height: 520 }}>
                        <TripsMap cities={tripMapCities} places={tripMapPlaces} summary={tripMapSummary} />
                    </Box>
                </Specimen>
                <Specimen label="empty — no mapped places yet">
                    <Box sx={{ height: 520 }}>
                        <TripsMap cities={[]} places={[]} summary={EMPTY_MAP_SUMMARY} />
                    </Box>
                </Specimen>
            </SpecimenGroup>
        </GalleryPage>
    )
}
