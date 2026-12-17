'use client'

/** Gallery specimens for the home page — Trips (the board or the pass you're
*  on, the Add expense receipt, the visa page) and the Health cards
*  (supplements, workouts, weight). The real home page is auth-gated; verify
*  these here. */
import { Box } from '@mui/material'
import { useEffect, useState } from 'react'

import DeparturesBoard from 'components/departures-board'
import BoardingPass from 'components/boarding-pass'
import PassportCard from 'components/home/passport-card'
import { TravelCardButton } from 'components/home/quick-actions'
import SupplementsCard from 'components/home/supplements-card'
import HomeLayout from 'components/home/home-layout'
import { useHomeHeaderStore } from 'components/home/home-header-store'
import HomePager from 'components/home/home-pager'
import { useHomePagerStore } from 'components/home/home-pager-store'
import { HomeSideRail } from 'components/home/home-side-rail'
import { HeaderQuote } from 'components/home/home-quote'
import WeightCard from 'components/home/weight-card'
import VisaPageCard from 'components/home/visa-page-card'
import WorkoutsCard from 'components/home/workouts-card'
import type { DaysSince, WeightLog, Workout, WorkoutPreset } from '@/lib/health-types'
import { isDone, type StackItem } from '@/lib/health/supplement-stack'
import type { Expense } from '@/lib/types'
import { buildPassport, passportNumber } from '@/lib/passport'
import { buildVisaPage } from '@/lib/visa-page'

import { GALLERY_TODAY, makePassTrip, makeTripStats } from '../fixtures'
import { presets } from '../health-fixtures'
import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'

const HOME_WIDTH = 311

const trips = [
    makePassTrip({
        name: 'Tokyo & Kyoto',
        slug: 'tokyo-kyoto',
        startDate: '2026-07-26',
        endDate: '2026-08-07',
    }),
    makePassTrip({
        name: 'Lisbon ’26',
        startDate: '2026-06-02',
        endDate: '2026-06-11',
    }),
    makePassTrip({
        name: 'Big Sur',
        startDate: '2026-03-14',
        endDate: '2026-03-17',
    }),
]

// --- Passport: finished trips through the real buildPassport ---
const past = (name: string, startDate: string, endDate: string, countries: string[], spent: number) =>
    makePassTrip({ name, slug: name.toLowerCase().replace(/\W+/g, '-'), startDate, endDate, countries, stats: makeTripStats({ yourShareUsd: spent }) })
const pastTrips = [
    past('Mexico City', '2025-12-04', '2025-12-13', ['MX'], 2140),
    past('Lisbon ’26', '2026-06-02', '2026-06-11', ['PT'], 1960),
    past('Seoul', '2026-05-02', '2026-05-09', ['KR'], 1380),
    past('Big Sur', '2026-03-14', '2026-03-17', ['US'], 0),
    past('Paris & London', '2025-06-28', '2025-07-06', ['FR', 'GB'], 2480),
    past('Southeast Asia Backpacking', '2024-12-28', '2025-01-18', ['TH', 'VN', 'KH'], 3120),
    past('Japan 2024', '2024-04-01', '2024-04-12', ['JP'], 4010),
    // Not stamped: still to come
    past('Tokyo & Kyoto', '2026-07-26', '2026-08-07', ['JP'], 0),
]
const passport = buildPassport(pastTrips, GALLERY_TODAY)
const passportShort = buildPassport(pastTrips.slice(1, 3), GALLERY_TODAY)
// Long names shrink to fit, then wrap; four countries show three flags + "+1"
const passportLong = buildPassport(
    [
        past('Southeast Asia Backpacking Extravaganza', '2025-02-01', '2025-02-28', ['TH', 'VN', 'KH', 'LA'], 3880),
        past('Bachelor Party in Las Vegas', '2025-09-12', '2025-09-15', ['US'], 940),
        past('Grandma’s 90th in Guadalajara', '2025-10-03', '2025-10-08', ['MX'], 610),
    ],
    GALLERY_TODAY
)
const HOLDER_NO = passportNumber('Ivan Wong', 'gallery@example.com')

// --- Visa page: lean expenses through the real buildVisaPage ---
let nextExpenseId = 900
const ex = (date: string, usd: number, city: string | null, spot: string, category = 'Food'): Expense =>
    ({
        id: String(nextExpenseId++),
        date,
        name: spot,
        costOriginal: usd,
        currency: 'USD',
        costConvertedUsd: usd,
        categorySlug: null,
        categoryName: category,
        locationName: city,
        place: null,
        paidBy: { id: '1' },
        isEveryone: true,
        splitBetween: [],
        coveredParticipants: [],
        localCurrencyReceived: null,
    }) as unknown as Expense

/** Japan, day 7 of 12: Tokyo → Kyoto (a two-city day) → a three-city day
 *  (+1); day 3 missed; the hotel (Lodging) is left out. */
const japanTrip = makePassTrip({ name: 'Japan ’26', slug: 'japan-26', startDate: '2026-07-08', endDate: '2026-07-19' })
const japanVisa = buildVisaPage(
    [
        ex('2026-07-08', 900, 'Tokyo', 'Park Hotel', 'Lodging'),
        ex('2026-07-08', 96, 'Tokyo', 'Ichiran Shibuya'),
        ex('2026-07-08', 46, 'Tokyo', 'Suica top-up', 'Transit'),
        ex('2026-07-09', 88, 'Tokyo', 'teamLab Planets', 'Attraction'),
        ex('2026-07-11', 64, 'Tokyo', 'Tsukiji breakfast'),
        ex('2026-07-11', 120, 'Kyoto', 'Shinkansen', 'Transit'),
        ex('2026-07-12', 210, 'Kyoto', 'Nishiki Market'),
        ex('2026-07-13', 55, 'Kyoto', 'Fushimi Inari snacks'),
        ex('2026-07-13', 30, 'Nara', 'Deer crackers'),
        ex('2026-07-13', 70, 'Osaka', 'Dotonbori'),
    ],
    japanTrip.startDate,
    japanTrip.endDate!
)

/** One city: stamps name the day's top spot instead. */
const lisbonVisa = buildVisaPage(
    [
        ex('2026-07-10', 48, 'Lisbon', 'Time Out Market'),
        ex('2026-07-10', 12, 'Lisbon', 'Tram 28', 'Transit'),
        ex('2026-07-11', 36, 'Lisbon', 'Pastéis de Belém'),
        ex('2026-07-11', 61, 'Lisbon', 'Jerónimos Monastery', 'Attraction'),
        ex('2026-07-13', 95, 'Lisbon', 'Cervejaria Ramiro'),
        ex('2026-07-14', 22, 'Lisbon', 'A Ginjinha'),
    ],
    '2026-07-10',
    '2026-07-16'
)

const dayAfter = (iso: string, n: number) => {
    const d = new Date(iso + 'T00:00:00')
    d.setDate(d.getDate() + n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** 30 days, logged on and off: cut to today + a row, then "+N days". */
const longVisa = buildVisaPage(
    Array.from({ length: 20 }, (_, i) => i)
        .filter((i) => i % 4 !== 2)
        .map((i) => ex(dayAfter('2026-06-25', i), 40 + ((i * 37) % 120), i < 9 ? 'Hanoi' : 'Hoi An', 'Street food')),
    '2026-06-25',
    '2026-07-24'
)

const ds = (muscleGroup: string, daysSince: number | null): DaysSince => ({
    muscleGroup,
    daysSince,
    lastDate: null,
})
const daysSince: DaysSince[] = [
    ds('Chest', 2),
    ds('Shoulders', 2),
    ds('Triceps', 2),
    ds('Upper Back', 4),
    ds('Biceps', 4),
    ds('Forearms', 4),
    ds('Legs', 11),
    ds('Lower Back', 9),
    ds('Core', 37),
    ds('Cardio', null),
]

/** Recent workouts consistent with the daysSince fixture above. */
const daysAgoIso = (n: number) => {
    const d = new Date(GALLERY_TODAY + 'T00:00:00')
    d.setDate(d.getDate() - n)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const recentWorkouts: Workout[] = [
    [2, ['Chest', 'Shoulders', 'Triceps']],
    [4, ['Lats', 'Biceps', 'Forearms']],
    [7, ['Chest', 'Front Delts']],
    [9, ['Lower Back']],
    [11, ['Quads', 'Hamstrings']],
    [11, ['Upper Back', 'Biceps']],
].map(([n, groups], i) => ({
    id: i + 1,
    date: daysAgoIso(n as number),
    notes: null,
    muscleGroups: (groups as string[]).map((name, j) => ({ id: j + 1, name })),
    exercises: [],
    createdAt: '',
}))

const initialStack: StackItem[] = [
    { supplementId: 1, name: 'Creatine', dosesPerDay: 1, taken: 1, logId: 1 },
    {
        supplementId: 2,
        name: 'Electrolytes',
        dosesPerDay: 3,
        taken: 2,
        logId: 2,
    },
    { supplementId: 3, name: 'Fish Oil', dosesPerDay: 2, taken: 1, logId: 3 },
    {
        supplementId: 4,
        name: 'Magnesium',
        dosesPerDay: 1,
        taken: 0,
        logId: null,
    },
    { supplementId: 5, name: 'Vitamin D', dosesPerDay: 1, taken: 1, logId: 5 },
    {
        supplementId: 6,
        name: 'Water (glasses)',
        dosesPerDay: 8,
        taken: 3,
        logId: 6,
    },
]

/** Tappable stack with local state, like the page's optimistic updates. */
function LiveStack({ start, night }: { start: StackItem[]; night?: boolean }) {
    const [items, setItems] = useState(start)
    // Late-night note: "Log for Tue" flips to the new day and back
    const [newDay, setNewDay] = useState(false)
    return (
        <SupplementsCard
            nightNote={
                !night
                    ? undefined
                    : newDay
                      ? { text: 'Logging for Tuesday.', action: 'Back to Mon', onAction: () => setNewDay(false) }
                      : { text: 'Counting for Monday until 6 AM.', action: 'Log for Tue', onAction: () => setNewDay(true) }
            }
            items={items}
            onTap={(item) =>
                setItems((cur) =>
                    cur.map((i) =>
                        i.supplementId === item.supplementId
                            ? {
                                  ...i,
                                  taken: Math.max(
                                      0,
                                      i.taken + (isDone(i) ? -1 : 1)
                                  ),
                              }
                            : i
                    )
                )
            }
            onUndo={(item) =>
                setItems((cur) =>
                    cur.map((i) =>
                        i.supplementId === item.supplementId
                            ? { ...i, taken: Math.max(0, i.taken - 1) }
                            : i
                    )
                )
            }
            onTakeRest={(rest) =>
                setItems((cur) =>
                    cur.map((i) =>
                        rest.some((r) => r.supplementId === i.supplementId)
                            ? { ...i, taken: i.dosesPerDay }
                            : i
                    )
                )
            }
            onReorder={(ids) =>
                setItems((cur) => ids.map((id) => cur.find((i) => i.supplementId === id)!))
            }
        />
    )
}

/** Weight logs as the API returns them (newest first); string ids like runtime. */
const weightLogs = (withToday: boolean): WeightLog[] =>
    [...(withToday ? [[0, 171.9]] : []), [2, 172.6], [3, 172.3], [5, 173.0], [9, 173.4]].map(([d, w], i) => ({
        id: ('w' + i) as unknown as number,
        date: daysAgoIso(d),
        weightLbs: w,
        createdAt: '',
    }))

/** Weigh-in with local state: Log adds today, Update edits it. */
function LiveWeight({ withToday = false }: { withToday?: boolean }) {
    const [logs, setLogs] = useState(() => weightLogs(withToday))
    return (
        <WeightCard
            logs={logs}
            today={GALLERY_TODAY}
            saving={false}
            onSave={({ lbs, id }) =>
                setLogs((cur) =>
                    id != null
                        ? cur.map((l) => (String(l.id) === String(id) ? { ...l, weightLbs: lbs } : l))
                        : [{ id: -1, date: GALLERY_TODAY, weightLbs: lbs, createdAt: '' }, ...cur]
                )
            }
        />
    )
}

function LiveWorkouts({ presetList }: { presetList: WorkoutPreset[] }) {
    const [applied, setApplied] = useState<number | null>(null)
    return (
        <WorkoutsCard
            daysSince={daysSince}
            workouts={recentWorkouts}
            today={GALLERY_TODAY}
            presets={presetList}
            applyingId={null}
            appliedId={applied}
            onApplyPreset={(p) => setApplied(p.id)}
        />
    )
}

/**
 * Home's frame, phone-sized: a scroll area with the id the app shell uses
 * (#main-scroll), a mock header that reads the same stores (compact quote +
 * the page rail), and the two-page pager. Trips: the board, Add expense
 * and filler cards (+/− to grow it until the greeting moves up). Health: the
 * live workouts + daily stack. Swipe on a touch screen, or tap the rail.
 * "Trips only" drops the Health page (no pager, no rail).
 */
function CompactHarness() {
    const [cards, setCards] = useState(2)
    const [hasHealth, setHasHealth] = useState(true)
    const compact = useHomeHeaderStore((st) => st.compact)
    const setStoreHealth = useHomePagerStore((st) => st.setHasHealth)
    useEffect(() => setStoreHealth(hasHealth), [hasHealth, setStoreHealth])
    const tripsPage = (
        <>
            <DeparturesBoard trips={trips} todayIso={GALLERY_TODAY} />
            <TravelCardButton href="#" tripName="Tokyo & Kyoto" tripWhen="IN 12 DAYS" />
            {Array.from({ length: cards }, (_, i) => (
                <Box key={i} sx={{ height: 110, border: '1px solid #090401', borderRadius: 1, boxShadow: '2px 2px 0 #090401', background: '#fffdf7', display: 'grid', placeItems: 'center', fontSize: 13 }}>
                    Card {i + 1}
                </Box>
            ))}
        </>
    )
    const btn = { font: 'inherit', fontSize: 13, padding: '4px 10px', border: '1px solid #090401', borderRadius: 4, background: '#f7cd83', cursor: 'pointer' }
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <button type="button" style={btn} onClick={() => setCards((n) => Math.max(0, n - 1))}>− card</button>
                <button type="button" style={btn} onClick={() => setCards((n) => n + 1)}>+ card</button>
                <button type="button" style={btn} onClick={() => setHasHealth((h) => !h)}>{hasHealth ? 'Trips only' : 'Add Health'}</button>
                <span style={{ fontSize: 12, fontFamily: 'monospace' }}>{cards} cards · compact: {String(compact)}</span>
            </Box>
            <Box sx={{ border: '2px solid #090401', borderRadius: 3, overflow: 'hidden', background: '#fefae0' }}>
                <Box sx={{ height: 56, display: 'flex', alignItems: 'center', gap: '10px', paddingX: 2, borderBottom: '1px dashed #b9ab8a' }}>
                    {compact && (
                        <>
                            <img src="/gus-fring.png" alt="" style={{ width: 36, height: 36, borderRadius: '100%', objectFit: 'cover' }} />
                            <Box sx={{ minWidth: 0 }}>
                                <HeaderQuote />
                            </Box>
                        </>
                    )}
                    <Box sx={{ flex: 1 }} />
                    <HomeSideRail />
                </Box>
                <Box id="main-scroll" sx={{ height: 560, overflowY: 'auto' }}>
                    <HomeLayout>
                        {hasHealth ? (
                            <HomePager
                                trips={tripsPage}
                                health={
                                    <>
                                        <LiveStack start={initialStack} />
                                        <LiveWorkouts presetList={presets} />
                                        <LiveWeight />
                                    </>
                                }
                            />
                        ) : (
                            tripsPage
                        )}
                    </HomeLayout>
                </Box>
            </Box>
        </Box>
    )
}

export default function HomeGallery() {
    return (
        <GalleryPage title="Home">
            <SpecimenGroup title="Home frame: Trips ⇄ Health pager, compact greeting">
                <Specimen label="swipe or tap the rail · add cards until the greeting moves up" width={HOME_WIDTH + 64}>
                    <CompactHarness />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Trips — on a trip">
                <Specimen label="the pass, Add expense, the visa page · two- and three-city days, day 3 missed" width={HOME_WIDTH}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <BoardingPass trip={japanTrip} todayIso={GALLERY_TODAY} />
                        <TravelCardButton href="#" tripName={japanTrip.name} tripWhen="DAY 7/12" />
                        <VisaPageCard page={japanVisa} today={GALLERY_TODAY} href="#" />
                    </Box>
                </Specimen>
                <Specimen label="one city — stamps name the day's top spot" width={HOME_WIDTH}>
                    <VisaPageCard page={lisbonVisa} today={GALLERY_TODAY} href="#" />
                </Specimen>
                <Specimen label="30-day trip — through today and a row, then +N" width={HOME_WIDTH}>
                    <VisaPageCard page={longVisa} today={GALLERY_TODAY} href="#" />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Trips — nothing on">
                <Specimen label="the board, Add expense to the next trip, the passport (7 trips: ‹ › turns the page)" width={HOME_WIDTH}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <DeparturesBoard trips={trips} todayIso={GALLERY_TODAY} />
                        <TravelCardButton href="#" tripName="Tokyo & Kyoto" tripWhen="IN 12 DAYS" />
                        <PassportCard passport={passport} holderNo={HOLDER_NO} />
                    </Box>
                </Specimen>
                <Specimen label="Add expense · long trip name" width={HOME_WIDTH}>
                    <TravelCardButton href="#" tripName="Southeast Asia Backpacking Extravaganza" tripWhen="ONGOING" />
                </Specimen>
                <Specimen label="passport, two trips — one row, no page turns" width={HOME_WIDTH}>
                    <PassportCard passport={passportShort} holderNo={HOLDER_NO} />
                </Specimen>
                <Specimen label="passport, long trip names — shrink to fit, then wrap" width={HOME_WIDTH}>
                    <PassportCard passport={passportLong} holderNo={HOLDER_NO} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Workouts">
                <Specimen
                    label="two columns, full names · tap a routine to mark it logged"
                    width={HOME_WIDTH}>
                    <LiveWorkouts presetList={presets} />
                </Specimen>
                <Specimen
                    label="no routines yet — the + grows a label"
                    width={HOME_WIDTH}>
                    <LiveWorkouts presetList={[]} />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Weight">
                <Specimen label="not weighed today — drag the ruler, then Log" width={HOME_WIDTH}>
                    <LiveWeight />
                </Specimen>
                <Specimen label="weighed today — Logged; drag to Update" width={HOME_WIDTH}>
                    <LiveWeight withToday />
                </Specimen>
            </SpecimenGroup>

            <SpecimenGroup title="Daily supplement stack">
                <Specimen
                    label="mixed — tap to take a dose; swipe a row left to Undo; Take the other N"
                    width={HOME_WIDTH}>
                    <LiveStack start={initialStack} />
                </Specimen>
                <Specimen label="all done" width={HOME_WIDTH}>
                    <LiveStack
                        start={initialStack
                            .slice(0, 3)
                            .map((i) => ({ ...i, taken: i.dosesPerDay }))}
                    />
                </Specimen>
                <Specimen
                    label="1am — doses still count for yesterday; tap the link to switch"
                    width={HOME_WIDTH}>
                    <LiveStack start={initialStack} night />
                </Specimen>
            </SpecimenGroup>
        </GalleryPage>
    )
}
