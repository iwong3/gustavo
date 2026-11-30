'use client'

import { Box } from '@mui/material'
import { useRouter } from 'next/navigation'
import { useRegisterFab } from 'providers/fab-provider'
import { useCallback, useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import BoardingPass from 'components/boarding-pass'
import { TripsListSkeleton } from 'components/skeleton/trip-skeletons'
import { PullToRefresh } from 'components/pull-to-refresh'
import { PrefetchOnVisible } from 'components/prefetch-on-visible'
import { prefetchTripData } from 'utils/trip-prefetch'
import { fetchTrips } from 'utils/api'
import { useToday } from 'hooks/use-today'

import { queryKeys } from '@/lib/query-keys'
import type { TripSummary } from '@/lib/types'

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

export default function TripsPage() {
    const queryClient = useQueryClient()
    const router = useRouter()

    const { data: trips = [], isPending: loading } = useQuery({
        queryKey: queryKeys.trips.list(),
        queryFn: fetchTrips,
    })

    const invalidateTrips = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: queryKeys.trips.all })
    }, [queryClient])

    // Local date, kept current (UTC would move trips a day early on US evenings)
    const now = useToday()
    const myTrips = trips.filter((t) => t.userRole !== null)
    const otherTrips = trips.filter((t) => t.userRole === null)
    const travellingTrips = myTrips.filter((t) => t.startDate <= now && t.endDate >= now)
    const upcomingTrips = myTrips.filter((t) => t.startDate > now)
    const pastTrips = myTrips.filter((t) => t.endDate < now)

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

    return (
        <PullToRefresh onRefresh={invalidateTrips} sx={{ minHeight: '100%' }}>
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                paddingX: 4,
                // No bottom padding: the last section's mb (= the card gap)
                // is the space above the FAB at max scroll
                paddingTop: 2,
                width: '100%',
            }}>
            {noTrips && (
                <Box
                    sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 1,
                        marginTop: 6,
                        textAlign: 'center',
                    }}>
                    <Box
                        sx={{
                            fontSize: 24,
                            fontFamily: 'var(--font-serif)',
                        }}>
                        No trips yet
                    </Box>
                    <Box
                        sx={{
                            fontSize: 14,
                            color: 'text.secondary',
                        }}>
                        Tap the + button to create your first trip.
                    </Box>
                </Box>
            )}
            <TripSection title="Now Travelling" trips={travellingTrips} />
            <TripSection title="Upcoming Trips" trips={upcomingTrips} />
            <TripSection title="Past Trips" trips={pastTrips} />
            <TripSection title="Other Trips" trips={otherTrips} />
        </Box>
        </PullToRefresh>
    )
}
