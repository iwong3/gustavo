'use client'

import { colors, healthColors } from '@/lib/colors'
import type {
    DaysSince,
    Supplement,
    SupplementLog,
    Workout,
    WorkoutPreset,
} from '@/lib/health-types'
import { buildStack } from '@/lib/health/supplement-stack'
import { queryKeys } from '@/lib/query-keys'
import type { WeightLog } from '@/lib/health-types'
import type { TripSummary } from '@/lib/types'
import { buildPassport, passportNumber } from '@/lib/passport'
import { buildVisaPage } from '@/lib/visa-page'
import { Box, Typography } from '@mui/material'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSession } from 'next-auth/react'
import Link from 'next/link'
import { useEffect, useMemo } from 'react'
import { getTablerIcon } from 'utils/icons'
import { fetchExpenses, fetchTrips } from 'utils/api'

import BoardingPass from 'components/boarding-pass'
import DeparturesBoard from 'components/departures-board'
import { HEADER_BG } from 'components/home/board-card'
import HomeLayout from 'components/home/home-layout'
import HomePager from 'components/home/home-pager'
import { useHomePagerStore } from 'components/home/home-pager-store'
import { HEALTH_PAGE_SEEN, useSeenBefore } from 'components/home/use-seen-section'
import {
    BoardSkeleton,
    HomeCardSkeleton,
    QuickActionsSkeleton,
} from 'components/skeleton/home-skeletons'
import {
    FROM_HOME,
    pickExpenseTrip,
    pickTravellingTrip,
    tripWhenLabel,
} from 'components/home/home-utils'
import PassportCard from 'components/home/passport-card'
import { TravelCardButton } from 'components/home/quick-actions'
import SupplementsCard from 'components/home/supplements-card'
import WeightCard, { type WeightSave } from 'components/home/weight-card'
import VisaPageCard from 'components/home/visa-page-card'
import WorkoutsCard from 'components/home/workouts-card'
import { PrefetchOnVisible } from 'components/prefetch-on-visible'
import { prefetchTripData } from 'utils/trip-prefetch'
import { useApplyWorkoutRoutine } from 'components/health/workout-presets'
import { useUrlView } from 'hooks/use-url-view'
import { useToday } from 'hooks/use-today'
import { useStackDay } from 'hooks/use-stack-day'
import { useDoseTaps, useReorderStack } from 'hooks/use-supplement-dose'
import { localDateString } from 'utils/time'
import { allSupplementsKey } from 'hooks/useSupplementData'
import { useUserPreferences } from 'hooks/useUserPreferences'
import { useWeightLogs } from 'hooks/useWeightLogs'

/**
 * Home: two pages you swipe between (HomePager; the header's rail switches
 * too). Trips: on a trip, its pass, Add expense and its visa page (a stamp
 * per day with spend); otherwise the board, Add expense (while a trip is
 * ongoing or coming up) and the passport of finished trips. Health: supplements,
 * workouts, then weight — the Health features you use, most-used first. The Health page appears once
 * you've used a Health feature, so trips-only people get one page and no
 * switch. Where Home opens is a setting (`homeOpensOn`, Trips by default).
 * Every section after the board only shows when it has something to do.
 *
 * Queries reuse the keys (and endpoints) of the pages they link to, so their
 * caches are shared both ways: saving a workout elsewhere updates home, and
 * landing on Health after home is instant.
 */

const fetchJson = async <T,>(url: string): Promise<T> => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Failed to fetch ${url}`)
    return res.json()
}

/** The board's stand-in before you're on any trip: a row into Trips. */
function NoTripsRow() {
    return (
        <Box
            component={Link}
            href="/gustavo/trips"
            sx={{
                'display': 'flex',
                'alignItems': 'center',
                'gap': 2,
                'padding': 2,
                'border': `1px solid ${colors.primaryBlack}`,
                'borderRadius': '8px',
                'backgroundColor': colors.primaryWhite,
                'boxShadow': `2px 2px 0px ${colors.primaryBlack}`,
                'textDecoration': 'none',
                'color': colors.primaryBlack,
                '&:active': {
                    boxShadow: `1px 1px 0px ${colors.primaryBlack}`,
                    transform: 'translate(1px, 1px)',
                },
                'transition': 'box-shadow 0.1s, transform 0.1s',
            }}>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    backgroundColor: '#e8edca',
                    border: `1.5px solid ${colors.primaryBlack}`,
                    boxShadow: `2px 2px 0px ${colors.primaryBlack}`,
                    flexShrink: 0,
                }}>
                {getTablerIcon({
                    name: 'IconPlaneDeparture',
                    size: 22,
                    stroke: 1.8,
                    color: colors.primaryBlack,
                    fill: colors.primaryWhite,
                })}
            </Box>
            <Typography sx={{ fontSize: 16, fontWeight: 600 }}>No trips yet</Typography>
        </Box>
    )
}

/** The group's trips (shared with the Trips page's cache). */
function useMyTrips() {
    const { data: trips = [], isPending } = useQuery({
        queryKey: queryKeys.trips.list(),
        queryFn: fetchTrips,
    })
    const myTrips = useMemo(
        () => trips.filter((t) => t.userRole !== null),
        [trips]
    )
    return { myTrips, isPending }
}

/** The split-flap departures board. */
function TripsSection({ today }: { today: string }) {
    const { myTrips, isPending } = useMyTrips()
    if (isPending) return <BoardSkeleton />
    if (myTrips.length === 0) return <NoTripsRow />
    return <DeparturesBoard trips={myTrips} todayIso={today} />
}

/** Add expense, to the ongoing trip, else the next one — hidden with neither. */
function ExpenseAction({ today }: { today: string }) {
    const { myTrips, isPending } = useMyTrips()
    const target = useMemo(
        () => pickExpenseTrip(myTrips, today),
        [myTrips, today]
    )
    // A placeholder only if this device showed the button last time
    const hadExpense = useSeenBefore('expense', isPending ? null : !!target)
    if (isPending) return hadExpense ? <QuickActionsSkeleton /> : null
    if (!target) return null
    return (
        <TravelCardButton
            href={`/gustavo/trips/${target.slug}/expenses/new?${FROM_HOME}`}
            tripName={target.name}
            tripWhen={tripWhenLabel(target, today)}
        />
    )
}

/** Log today's weight from Home: POST a new log, or PUT today's. Optimistic,
 *  so the button turns to Logged at once; refetched after. */
function useSaveWeight(today: string) {
    const queryClient = useQueryClient()
    return useMutation({
        mutationFn: async ({ lbs, id }: WeightSave) => {
            const res = await fetch(id != null ? `/api/health/weight-logs/${id}` : '/api/health/weight-logs', {
                method: id != null ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: today, weightLbs: lbs }),
            })
            if (!res.ok) throw new Error('Weight save failed')
        },
        onMutate: async ({ lbs, id }: WeightSave) => {
            const key = queryKeys.health.weightLogs
            await queryClient.cancelQueries({ queryKey: key })
            const prev = queryClient.getQueryData<WeightLog[]>(key)
            queryClient.setQueryData<WeightLog[]>(key, (logs = []) =>
                id != null
                    ? logs.map((l) => (String(l.id) === String(id) ? { ...l, weightLbs: lbs } : l))
                    : [{ id: -Date.now(), date: today, weightLbs: lbs, createdAt: new Date().toISOString() }, ...logs]
            )
            return { prev }
        },
        onError: (_e, _v, ctx) => {
            if (ctx?.prev) queryClient.setQueryData(queryKeys.health.weightLogs, ctx.prev)
        },
        onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.health.weightLogs }),
        meta: { errorToast: "Couldn't log your weight. Try again." },
    })
}

/** Weigh-in with the drag ruler, once you've weighed in before. */
function WeightSection({ today }: { today: string }) {
    const { logs, loading } = useWeightLogs()
    const { mutate, isPending } = useSaveWeight(today)
    const hadWeight = useSeenBefore('weight', loading ? null : logs.length > 0)
    if (loading) return hadWeight ? <HomeCardSkeleton headerBg={healthColors.weight} rows={2} /> : null
    if (logs.length === 0) return null
    return <WeightCard logs={logs} today={today} saving={isPending} onSave={mutate} />
}

/** Your finished trips, stamped — hidden until you have one. */
function PassportSection({ today }: { today: string }) {
    const { myTrips, isPending } = useMyTrips()
    const passport = useMemo(() => buildPassport(myTrips, today), [myTrips, today])
    const { data: session } = useSession()
    const holderNo = passportNumber(session?.user?.name, session?.user?.email)
    if (isPending || passport.stamps.length === 0) return null
    return <PassportCard passport={passport} holderNo={holderNo} />
}

/** The trip you're on: its pass, as on the Trips page (taps through to
*  its expenses, warming them on the way). */
function TravellingPass({ trip, today }: { trip: TripSummary; today: string }) {
    const queryClient = useQueryClient()
    return (
        <PrefetchOnVisible
            href={`/gustavo/trips/${trip.slug}/expenses`}
            onVisible={() => prefetchTripData(queryClient, trip.id)}>
            <BoardingPass trip={trip} todayIso={today} />
        </PrefetchOnVisible>
    )
}

/** The visa page for the trip you're on — its expenses query is the
*  Expenses page's own, so either one loads the other. */
function VisaSection({ trip, today }: { trip: TripSummary & { endDate: string }; today: string }) {
    const { data, isPending } = useQuery({
        queryKey: queryKeys.trips.expenses(trip.id),
        queryFn: () => fetchExpenses(trip.id),
    })
    const page = useMemo(
        () => (data ? buildVisaPage(data, trip.startDate, trip.endDate) : null),
        [data, trip.startDate, trip.endDate]
    )
    if (isPending) return <HomeCardSkeleton headerBg={HEADER_BG} rows={2} />
    if (!page) return null
    return <VisaPageCard page={page} today={today} href={`/gustavo/trips/${trip.slug}/expenses`} />
}

/**
 * The recent-workouts window. The Health hub shows this list at 30D until the
 * full history loads (useWorkoutData's placeholder), so home → Health is
 * instant; the history strip reads the last 14 days of it.
 */
const HEALTH_WINDOW_DAYS = 30

/** Routines → one-tap log with Undo; muscle groups with a 14-day history strip. */
function WorkoutsSection({ today }: { today: string }) {
    const windowStart = useMemo(() => {
        const d = new Date(today + 'T00:00:00')
        d.setDate(d.getDate() - (HEALTH_WINDOW_DAYS - 1))
        return localDateString(d)
    }, [today])
    const recentQ = useQuery({
        queryKey: [
            ...queryKeys.health.workouts.list(),
            { startDate: windowStart, endDate: today },
        ],
        queryFn: () =>
            fetchJson<Workout[]>(
                `/api/health/workouts?startDate=${windowStart}&endDate=${today}`
            ),
    })
    const daysSinceQ = useQuery({
        queryKey: queryKeys.health.workouts.daysSince,
        queryFn: () =>
            fetchJson<DaysSince[]>(
                `/api/health/workouts/days-since?today=${today}`
            ),
    })
    const presetsQ = useQuery({
        queryKey: queryKeys.health.presets.byType('workout'),
        queryFn: () =>
            fetchJson<WorkoutPreset[]>('/api/health/presets?type=workout'),
    })
    const { apply, applyingId, appliedId } = useApplyWorkoutRoutine(today)

    const daysSince = daysSinceQ.data ?? []
    // Shows once you've ever logged a workout
    const hasWorkouts = daysSince.some((d) => d.daysSince !== null)
    const hadWorkouts = useSeenBefore('workouts', daysSinceQ.isPending ? null : hasWorkouts)
    if (daysSinceQ.isPending) {
        return hadWorkouts ? <HomeCardSkeleton headerBg={healthColors.workouts} rows={5} logRow /> : null
    }
    if (!hasWorkouts) return null
    return (
        <WorkoutsCard
            daysSince={daysSince}
            workouts={recentQ.data ?? []}
            today={today}
            presets={presetsQ.data ?? []}
            applyingId={applyingId}
            appliedId={appliedId}
            onApplyPreset={apply}
        />
    )
}

/** Today's daily stack, one tap per dose, with Undo. */
function SupplementsSection() {
    // Before 6am taps count for yesterday; the note says so (useStackDay)
    const { date, nightNote } = useStackDay()
    const supplementsQ = useQuery({
        queryKey: allSupplementsKey,
        queryFn: () =>
            fetchJson<Supplement[]>('/api/health/supplements?all=true'),
    })
    const logsQ = useQuery({
        queryKey: queryKeys.health.supplementLogs.byDate(date),
        queryFn: () =>
            fetchJson<SupplementLog[]>(
                `/api/health/supplement-logs?date=${date}`
            ),
    })
    // No Undo toast: it pops up over the bottom rows, so a quick tap on the
    // next supplement hit its Undo instead. The card shows each dose, and
    // Undo stays one tap (done row) or a swipe away.
    const { onTap, onUndo, onTakeRest } = useDoseTaps(date, { undoToast: false })
    const onReorder = useReorderStack()

    const items = useMemo(
        () => buildStack(supplementsQ.data ?? [], logsQ.data ?? []),
        [supplementsQ.data, logsQ.data]
    )

    const stackPending = logsQ.isPending || supplementsQ.isPending
    const hadStack = useSeenBefore('supplements', stackPending ? null : items.length > 0)
    if (stackPending) {
        return hadStack ? <HomeCardSkeleton headerBg={healthColors.supplements} rows={4} meter /> : null
    }
    if (items.length === 0) return null
    return (
        <SupplementsCard
            items={items}
            onTap={onTap}
            onUndo={onUndo}
            onTakeRest={onTakeRest}
            onReorder={onReorder}
            nightNote={nightNote}
        />
    )
}

/**
 * Whether you get a Health page: you've logged a workout, have a daily stack,
 * or have weighed in. The same queries as the Health sections (shared
 * cache). While they load, it's whatever this device saw last time, so the
 * page doesn't flash in or out.
 */
function useHasHealth(today: string): boolean {
    const daysSinceQ = useQuery({
        queryKey: queryKeys.health.workouts.daysSince,
        queryFn: () =>
            fetchJson<DaysSince[]>(`/api/health/workouts/days-since?today=${today}`),
    })
    const { date } = useStackDay()
    const supplementsQ = useQuery({
        queryKey: allSupplementsKey,
        queryFn: () => fetchJson<Supplement[]>('/api/health/supplements?all=true'),
    })
    const logsQ = useQuery({
        queryKey: queryKeys.health.supplementLogs.byDate(date),
        queryFn: () => fetchJson<SupplementLog[]>(`/api/health/supplement-logs?date=${date}`),
    })
    const { logs: weightLogs, loading: weightPending } = useWeightLogs()

    const hasWorkouts = (daysSinceQ.data ?? []).some((d) => d.daysSince !== null)
    const hasStack = useMemo(
        () => buildStack(supplementsQ.data ?? [], logsQ.data ?? []).length > 0,
        [supplementsQ.data, logsQ.data]
    )
    const any = hasWorkouts || hasStack || weightLogs.length > 0
    const pending =
        daysSinceQ.isPending || supplementsQ.isPending || logsQ.isPending || weightPending
    const known = any || !pending
    const hadHealth = useSeenBefore(HEALTH_PAGE_SEEN, known ? any : null)
    return known ? any : hadHealth
}

/** Trips page. On a trip: its pass, Add expense, then its visa page.
*  Otherwise: the departures board, Add expense, and your passport. */
function TripsPage({ today }: { today: string }) {
    const { myTrips } = useMyTrips()
    const travelling = useMemo(() => pickTravellingTrip(myTrips, today), [myTrips, today])
    if (travelling?.endDate == null) {
        return (
            <>
                <TripsSection today={today} />
                <ExpenseAction today={today} />
                <PassportSection today={today} />
            </>
        )
    }
    const trip = travelling as TripSummary & { endDate: string }
    return (
        <>
            <TravellingPass trip={trip} today={today} />
            <ExpenseAction today={today} />
            <VisaSection trip={trip} today={today} />
        </>
    )
}

/** Health page: the cards for the features you use, most-used first. */
function HealthPage({ today }: { today: string }) {
    return (
        <>
            <SupplementsSection />
            <WorkoutsSection today={today} />
            <WeightSection today={today} />
        </>
    )
}

export default function GustavoHomePage() {
    // Kept current: the home page can sit open overnight in the PWA
    const today = useToday()
    const hasHealth = useHasHealth(today)
    const { prefs } = useUserPreferences()
    const side = useHomePagerStore((st) => st.side)
    const setSide = useHomePagerStore((st) => st.setSide)
    const setHasHealth = useHomePagerStore((st) => st.setHasHealth)

    // The header's rail shows only with a Health page to switch to
    useEffect(() => setHasHealth(hasHealth), [hasHealth, setHasHealth])
    // First visit this session: open on your chosen page
    useEffect(() => {
        // Read again: the URL may have just set it (below)
        if (!prefs || useHomePagerStore.getState().side !== null) return
        setSide(prefs.homeOpensOn === 'health' && hasHealth ? 'health' : 'trips')
    }, [side, prefs, hasHealth, setSide])
    // Always in the URL with a Health page: which side is the default is yours
    useUrlView({ side: hasHealth || side === 'health' ? side : null }, (params) =>
        setSide(params.get('side') === 'health' ? 'health' : 'trips')
    )

    // Trips-only people get one page: no pager, no rail
    return (
        <HomeLayout>
            {hasHealth ? (
                <HomePager
                    trips={<TripsPage today={today} />}
                    health={<HealthPage today={today} />}
                />
            ) : (
                <TripsPage today={today} />
            )}
        </HomeLayout>
    )
}
