'use client'

/**
 * The Trips page's header controls, top right: the world map button, then
 * the Trips | Ongoing switch (the shared SideRail, as on Home). The map
 * covers both sides — every place you've logged, ongoing trips included —
 * so it's up here rather than in either list. The button matches the
 * switch: same height, outline and paper fill; no hard shadow. The switch
 * is hidden until there's an ongoing trip.
 */
import { Box } from '@mui/material'
import { IconPlaneDeparture, IconTicket, IconWorld } from '@tabler/icons-react'
import Link from 'next/link'

import { colors } from '@/lib/colors'
import { RAIL_HEIGHT, type RailCell, SideRail } from 'components/side-pager/side-rail'

import { type TripsSide, useTripsSideStore } from './trips-side-store'

const CELLS: readonly [RailCell<TripsSide>, RailCell<TripsSide>] = [
    { side: 'trips', label: 'Trips', Icon: IconPlaneDeparture },
    { side: 'ongoing', label: 'Ongoing', Icon: IconTicket },
]

export function TripsListHeaderControls() {
    const hasOngoing = useTripsSideStore((st) => st.hasOngoing)
    return (
        <>
            <Box
                component={Link}
                href="/gustavo/trips/map"
                aria-label="Your trip map"
                sx={{
                    'display': 'flex',
                    'alignItems': 'center',
                    'justifyContent': 'center',
                    'width': RAIL_HEIGHT,
                    'height': RAIL_HEIGHT,
                    'flexShrink': 0,
                    'boxSizing': 'border-box',
                    'borderRadius': 999,
                    'border': `1px solid ${colors.primaryBlack}`,
                    'backgroundColor': colors.primaryWhite,
                    'color': colors.primaryBlack,
                    'textDecoration': 'none',
                    'cursor': 'pointer',
                    '& svg': { transition: 'transform 0.1s' },
                    '&:active svg': { transform: 'scale(0.9)' },
                }}>
                <IconWorld size={16} stroke={2.2} />
            </Box>
            {hasOngoing && <SideRail store={useTripsSideStore} cells={CELLS} ariaLabel="Trips page" />}
        </>
    )
}
