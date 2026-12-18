'use client'

import { Box } from '@mui/material'
import { useState } from 'react'

import { colors, hardShadow, pressShadowSx } from '@/lib/colors'
import GamesPage from '@/gustavo/games/page'
import { ClientOnly } from 'components/client-only'
import { FleetfallApp } from 'components/games/fleetfall/fleetfall-app'
import { HeaderSlotProvider, HeaderSlotTarget } from 'components/header-slot'

import { GalleryPage, Specimen, SpecimenGroup } from '../gallery-ui'

/** The Games page, and Fleetfall itself — it plays against this browser's
 *  real save slot (localStorage), so Resume / reload behave as in the app. */
export default function GamesGallery() {
    const [launch, setLaunch] = useState<null | 'resume' | 'new'>(null)
    const [cardKey, setCardKey] = useState(0)

    return (
        <GalleryPage title="Games">
            <SpecimenGroup title="Games page">
                <Specimen label="Card (Resume shows when a game is saved)">
                    <HeaderSlotProvider>
                        <Box sx={{ display: 'flex', alignItems: 'center', height: 56, px: 2 }}>
                            <HeaderSlotTarget />
                        </Box>
                        {/* The app shell renders pages client-only; match it (the card reads localStorage) */}
                        <ClientOnly>
                            <GamesPage key={cardKey} />
                        </ClientOnly>
                    </HeaderSlotProvider>
                </Specimen>
            </SpecimenGroup>
            <SpecimenGroup title="Fleetfall">
                <Specimen label="Full screen — Leave returns here">
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        {(['resume', 'new'] as const).map((mode) => (
                            <Box
                                key={mode}
                                component="button"
                                onClick={() => setLaunch(mode)}
                                sx={{
                                    flex: 1,
                                    height: 40,
                                    borderRadius: '4px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                    backgroundColor: mode === 'resume' ? colors.primaryYellow : colors.primaryWhite,
                                    ...hardShadow,
                                    ...pressShadowSx,
                                }}>
                                {mode === 'resume' ? 'Open (resume)' : 'Open (new game)'}
                            </Box>
                        ))}
                    </Box>
                </Specimen>
            </SpecimenGroup>
            {launch && (
                <FleetfallApp
                    startNew={launch === 'new'}
                    onExit={() => {
                        setLaunch(null)
                        setCardKey((k) => k + 1)
                    }}
                />
            )}
        </GalleryPage>
    )
}
