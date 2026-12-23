'use client'

import { Box } from '@mui/material'
import { useRouter } from 'next/navigation'
import { useRegisterFab } from 'providers/fab-provider'
import { useCallback, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import BoardingPass from 'components/boarding-pass'
import SidePager from 'components/side-pager/side-pager'
import { TripsListSkeleton } from 'components/skeleton/trip-skeletons'
import { type TripsSide, useTripsSideStore } from 'components/trips-page/trips-side-store'
import { PullToRefresh } from 'components/pull-to-refresh'
import { PrefetchOnVisible } from 'components/prefetch-on-visible'
import { prefetchTripData } from 'utils/trip-prefetch'
import { fetchTrips } from 'utils/api'
import { useToday } from 'hooks/use-today'
import { useUrlView } from 'hooks/use-url-view'

import { queryKeys } from '@/lib/query-keys'
import { isDatedTrip, sortOngoingTrips } from '@/lib/trip-dates'
import type { TripSummary } from '@/lib/types'

const SIDES = ['trips', 'ongoing'] as const satisfies readonly [TripsSide, TripsSide]
/** The page's padding: horizontal (theme units) and top (px). */
const PAD_X = 4
const PAD_TOP = 16

// Trip edit/delete live inside the trip (tap its name in the header → Edit
// Trip) — passes just navigate.
function TripSection({ title, trips }: { title: string; trips: TripSummary[] }) {
    const queryClient = useQueryClient()
    if (trips.length === 0) return null
    return (
        <>
            <Box
                sx={{
                    display: 'flex',
                    alignItems: 'center',
                    marginBottom: 2,
                    width: '100%',
                    fontSize: 24,
                    fontFamily: 'var(--font-serif)',
                }}>
                {title}
            </Box>
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    width: '100%',
                    marginBottom: 2,
                }}>
                {/* A pass in view warms its trip's route AND data, so tapping
                    it usually opens an already-loaded trip */}
                {trips.map((t) => (
                    <PrefetchOnVisible
                        key={t.id}
                        href={`/gustavo/trips/${t.slug}/expenses`}
                        onVisible={() => prefetchTripData(queryClient, t.id)}>
                        <BoardingPass trip={t} />
                    </PrefetchOnVisible>
                ))}
            </Box>
        </>
    )
}

function EmptyState({ title, text }: { title: string; text: string }) {
    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 1,
                marginTop: 6,
                textAlign: 'center',
            }}>
            <Box sx={{ fontSize: 24, fontFamily: 'var(--font-serif)' }}>{title}</Box>
            <Box sx={{ fontSize: 14, color: 'text.secondary' }}>{text}</Box>
        </Box>
    )
}

/**
 * The Trips page: two sides, as on Home — Trips (Now Travelling, Upcoming,
 * Past, Other) and Ongoing (no end date, e.g. a local eats log) — that you
 * swipe between or switch with the header's Trips | Ongoing rail (beside
 * the world map button: trips-list-header-controls). No ongoing trips, no
 * Ongoing side: just the list, and no switch.
 */
export default function TripsPage() {
    const queryClient = useQueryClient()
    const router = useRouter()

    const { data: trips = [], isPending: loading, isSuccess: loaded } = useQuery({
        queryKey: queryKeys.trips.list(),
        queryFn: fetchTrips,
    })

    const invalidateTrips = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.trips.all })
    }, [queryClient])

    // Local date, kept current (UTC would move trips a day early on US evenings)
    const now = useToday()
    // Ongoing trips (no end date) have a side of their own. Yours first, then
    // any public ones you can see; most recently used first.
    const datedTrips = trips.filter(isDatedTrip)
    const myOngoing = sortOngoingTrips(trips.filter((t) => t.endDate == null && t.userRole !== null))
    const otherOngoing = sortOngoingTrips(trips.filter((t) => t.endDate == null && t.userRole === null))
    const myTrips = datedTrips.filter((t) => t.userRole !== null)
    const otherTrips = datedTrips.filter((t) => t.userRole === null)
    const travellingTrips = myTrips.filter((t) => t.startDate <= now && t.endDate >= now)
    const upcomingTrips = myTrips.filter((t) => t.startDate > now)
    const pastTrips = myTrips.filter((t) => t.endDate < now)
    const hasOngoing = myOngoing.length + otherOngoing.length > 0

    // The header's switch shows once there's an Ongoing side (decided after
    // the load, so it doesn't flicker off while the cache restores, or on a
    // failed load); with none left, back to Trips
    const setHasOngoing = useTripsSideStore((st) => st.setHasOngoing)
    useEffect(() => {
        if (!loaded) return
        setHasOngoing(hasOngoing)
        if (!hasOngoing && useTripsSideStore.getState().side === 'ongoing') {
            useTripsSideStore.getState().setSide('trips')
        }
    }, [loaded, hasOngoing, setHasOngoing])

    const side = useTripsSideStore((st) => st.side)
    useUrlView({ side: side === 'ongoing' ? side : null }, (params) =>
        useTripsSideStore.getState().setSide(params.get('side') === 'ongoing' ? 'ongoing' : 'trips')
    )

    // The + starts a trip; on the Ongoing side, an ongoing one (the form
    // reads the side: app/gustavo/trips/new)
    useRegisterFab(
        useCallback(() => {
            router.push('/gustavo/trips/new')
        }, [router])
    )

    // Warm the new-trip route so the FAB opens the form instantly
    useEffect(() => {
        router.prefetch('/gustavo/trips/new')
    }, [router])

    // Same skeleton as the route's loading.tsx, so a slow load doesn't swap
    // one placeholder for another
    if (loading) return <TripsListSkeleton />

    const noTrips =
        travellingTrips.length === 0 &&
        upcomingTrips.length === 0 &&
        pastTrips.length === 0 &&
        otherTrips.length === 0

    const tripsSide = (
        <>
            {noTrips && (
                <EmptyState
                    title="No trips yet"
                    text={
                        hasOngoing
                            ? 'Your ongoing trips are on the Ongoing side.'
                            : 'Tap the + button to create your first trip.'
                    }
                />
            )}
            <TripSection title="Now Travelling" trips={travellingTrips} />
            <TripSection title="Upcoming Trips" trips={upcomingTrips} />
            <TripSection title="Past Trips" trips={pastTrips} />
            <TripSection title="Other Trips" trips={otherTrips} />
        </>
    )
    const ongoingSide = (
        <>
            <TripSection title="Ongoing Trips" trips={myOngoing} />
            <TripSection title="Other Ongoing Trips" trips={otherOngoing} />
        </>
    )

    return (
        <PullToRefresh onRefresh={invalidateTrips} sx={{ minHeight: '100%' }}>
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    paddingX: PAD_X,
                    // No bottom padding: the last section's mb (= the card
                    // gap) is the space above the FAB at max scroll
                    paddingTop: `${PAD_TOP}px`,
                    width: '100%',
                }}>
                {hasOngoing ? (
                    <SidePager
                        store={useTripsSideStore}
                        sides={SIDES}
                        pages={[tripsSide, ongoingSide]}
                        padX={PAD_X}
                        topGap={PAD_TOP}
                        gap={0}
                    />
                ) : (
                    tripsSide
                )}
            </Box>
        </PullToRefresh>
    )
}
