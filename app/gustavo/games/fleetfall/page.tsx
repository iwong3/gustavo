'use client'

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

import { FleetfallApp } from 'components/games/fleetfall/fleetfall-app'

/** Fleetfall, full screen. `?new=1` opens setup instead of resuming the saved game. */
export default function FleetfallPage() {
    return (
        <Suspense fallback={null}>
            <FleetfallRoute />
        </Suspense>
    )
}

function FleetfallRoute() {
    const startNew = useSearchParams().get('new') === '1'
    return <FleetfallApp startNew={startNew} />
}
