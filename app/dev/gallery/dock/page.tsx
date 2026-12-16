'use client'

import { Box } from '@mui/material'
import {
    IconDice5,
    IconHeartbeat,
    IconHome,
    IconPlaneDeparture,
    IconSettings,
} from '@tabler/icons-react'
import { useState } from 'react'

import { colors } from '@/lib/colors'
import { DockTabBar, type DockTab } from 'components/dock-tab-bar'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'

const FIVE: DockTab[] = [
    { label: 'Home', href: '#home', icon: IconHome },
    { label: 'Trips', href: '#trips', icon: IconPlaneDeparture },
    { label: 'Health', href: '#health', icon: IconHeartbeat },
    { label: 'Games', href: '#games', icon: IconDice5 },
    { label: 'Settings', href: '#settings', icon: IconSettings },
]
const FOUR = FIVE.filter((t) => t.label !== 'Games')

/** Tap a tab to slide the pill. The dock is position: fixed; the transformed
 *  stage becomes its containing block, so it pins to the stage's bottom. */
function Stage({ tabs }: { tabs: DockTab[] }) {
    const [active, setActive] = useState(tabs[0].href)
    return (
        <Box
            sx={{
                position: 'relative',
                transform: 'translateZ(0)',
                height: 96,
                backgroundColor: colors.secondaryYellow,
            }}>
            <DockTabBar
                tabs={tabs}
                activeHref={active}
                onTabClick={(e, href) => {
                    e.preventDefault()
                    setActive(href)
                }}
            />
        </Box>
    )
}

export default function DockGallery() {
    return (
        <GalleryPage title="Bottom dock">
            <SpecimenGroup title="Tab bar — tap a tab to slide the pill">
                <Specimen label="5 tabs">
                    <Stage tabs={FIVE} />
                </Specimen>
                <Specimen label="4 tabs">
                    <Stage tabs={FOUR} />
                </Specimen>
            </SpecimenGroup>
        </GalleryPage>
    )
}
