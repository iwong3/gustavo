'use client'

/**
 * HomeSideRail — the header's switch between Home's two pages (HomePager):
 * the shared SideRail with the Trips and Health icons (the tab bar's).
 * Hidden until you have a Health page.
 */
import { IconHeartbeat, IconPlaneDeparture } from '@tabler/icons-react'

import { type RailCell, SideRail } from 'components/side-pager/side-rail'

import { type HomeSide, useHomePagerStore } from './home-pager-store'

const CELLS: readonly [RailCell<HomeSide>, RailCell<HomeSide>] = [
    { side: 'trips', label: 'Trips', Icon: IconPlaneDeparture },
    { side: 'health', label: 'Health', Icon: IconHeartbeat },
]

export function HomeSideRail() {
    const hasHealth = useHomePagerStore((st) => st.hasHealth)
    if (!hasHealth) return null
    return <SideRail store={useHomePagerStore} cells={CELLS} ariaLabel="Home page" />
}
