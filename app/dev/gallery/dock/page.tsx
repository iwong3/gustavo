'use client'

import { Box } from '@mui/material'
import {
    IconDeviceTv,
    IconDice5,
    IconHeartbeat,
    IconHome,
    IconPlaneDeparture,
    IconSettings,
} from '@tabler/icons-react'
import { useState } from 'react'

import { colors } from '@/lib/colors'
import { DockTabBar, type DockTab } from 'components/dock-tab-bar'
import { roomBackground } from 'components/watch/room'
import { UpdatePill } from 'components/update-pill'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'

const SIX: DockTab[] = [
    { label: 'Home', href: '#home', icon: IconHome },
    { label: 'Trips', href: '#trips', icon: IconPlaneDeparture },
    { label: 'Health', href: '#health', icon: IconHeartbeat },
    { label: 'Watch', href: '#watch', icon: IconDeviceTv },
    { label: 'Games', href: '#games', icon: IconDice5 },
    { label: 'Settings', href: '#settings', icon: IconSettings },
]
const FIVE = SIX.filter((t) => t.label !== 'Watch')
const FOUR = FIVE.filter((t) => t.label !== 'Games')

/** Tap a tab to slide the pill. The dock is position: fixed; the transformed
 *  stage becomes its containing block, so it pins to the stage's bottom. */
function Stage({ tabs, sign }: { tabs: DockTab[]; sign?: boolean }) {
    const [active, setActive] = useState(tabs[sign ? 3 : 0].href)
    return (
        <Box
            sx={{
                position: 'relative',
                transform: 'translateZ(0)',
                height: 96,
                background: sign ? roomBackground(700) : colors.secondaryYellow,
            }}>
            <DockTabBar
                tabs={tabs}
                sign={sign}
                activeHref={active}
                onTabClick={(e, href) => {
                    e.preventDefault()
                    setActive(href)
                }}
            />
        </Box>
    )
}

/** The pill above the dock, as it sits in the app. × remounts it (replays the entrance). */
function PillStage({ updating = false }: { updating?: boolean }) {
    const [key, setKey] = useState(0)
    return (
        <Box
            sx={{
                position: 'relative',
                transform: 'translateZ(0)',
                height: 150,
                backgroundColor: colors.secondaryYellow,
            }}>
            <UpdatePill
                key={key}
                updating={updating}
                onUpdate={() => {}}
                onDismiss={() => setKey((k) => k + 1)}
            />
            <DockTabBar tabs={FOUR} activeHref={FOUR[0].href} onTabClick={(e) => e.preventDefault()} />
        </Box>
    )
}

export default function DockGallery() {
    return (
        <GalleryPage title="Bottom dock">
            <SpecimenGroup title="Tab bar — tap a tab to slide the pill">
                <Specimen label="6 tabs">
                    <Stage tabs={SIX} />
                </Specimen>
                <Specimen label="On Watch pages">
                    <Stage tabs={SIX} sign />
                </Specimen>
                <Specimen label="5 tabs">
                    <Stage tabs={FIVE} />
                </Specimen>
                <Specimen label="4 tabs">
                    <Stage tabs={FOUR} />
                </Specimen>
            </SpecimenGroup>
            <SpecimenGroup title="Update pill — new version downloaded (app-update.tsx)">
                <Specimen label="ready">
                    <PillStage />
                </Specimen>
                <Specimen label="updating">
                    <PillStage updating />
                </Specimen>
            </SpecimenGroup>
        </GalleryPage>
    )
}
