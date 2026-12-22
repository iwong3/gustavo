'use client'

import { WatchRouteSkeleton } from 'components/skeleton/watch-skeletons'

// Instant on-tap placeholder; also covers the nested routes (search, a title)
export default function Loading() {
    return <WatchRouteSkeleton />
}
