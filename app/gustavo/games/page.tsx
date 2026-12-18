'use client'

import { Box, Typography } from '@mui/material'
import { IconDice5, IconPlayerPlayFilled, IconPlus } from '@tabler/icons-react'
import Link from 'next/link'
import { useState } from 'react'

import { colors, hardShadow, pressShadowSx } from '@/lib/colors'
import { loadSave } from '@/lib/games/fleetfall/save'
import { HeaderTitle } from 'components/header-title'

const FLEETFALL_HREF = '/gustavo/games/fleetfall'

/**
 * Games — one card per game. Games save on the device (localStorage), so a
 * card offers Resume when there's a game in progress.
 */
export default function GamesPage() {
    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                maxWidth: 450,
                minHeight: '100%',
                paddingX: 2,
                paddingTop: 2,
                paddingBottom: 3,
                gap: 2,
            }}>
            <HeaderTitle icon={<IconDice5 size={18} stroke={2} />} title="Games" />
            <FleetfallCard />
        </Box>
    )
}

function FleetfallCard() {
    // Read once on mount — the save only changes inside the game
    const [save] = useState(() => loadSave())
    const me = save?.state.players[0]

    return (
        <Box sx={{ ...hardShadow, borderRadius: '4px', overflow: 'hidden', backgroundColor: colors.primaryWhite }}>
            {/* Banner in the game's own look: deep space + gold title */}
            <Box
                sx={{
                    height: 96,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 0.5,
                    borderBottom: `1px solid ${colors.primaryBlack}`,
                    background: [
                        'radial-gradient(1px 1px at 12% 30%, #fff9, transparent 60%)',
                        'radial-gradient(1.5px 1.5px at 78% 22%, #fffa, transparent 60%)',
                        'radial-gradient(1px 1px at 42% 78%, #fff8, transparent 60%)',
                        'radial-gradient(1px 1px at 90% 70%, #fff7, transparent 60%)',
                        'radial-gradient(ellipse at 80% 0%, #3b1d6e88, transparent 60%)',
                        'radial-gradient(ellipse at 0% 100%, #0e4b6e88, transparent 55%)',
                        '#05070f',
                    ].join(', '),
                }}>
                <Typography
                    sx={{
                        fontSize: 26,
                        fontWeight: 800,
                        letterSpacing: '0.16em',
                        color: '#fde68a',
                        textShadow: '0 0 18px #f59e0b66',
                    }}>
                    FLEETFALL
                </Typography>
                <Typography sx={{ fontSize: 12, color: '#8b95b5', letterSpacing: '0.04em' }}>
                    Build a fleet · roll the dice · race to 40 VP
                </Typography>
            </Box>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, padding: 1.5 }}>
                <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
                    {save && me
                        ? `In progress — round ${save.state.round}, you have ${me.vp} VP, ${save.state.n} players.`
                        : 'You vs 1–4 bots. Games save on this device.'}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    {save ? (
                        <>
                            <CardButton href={FLEETFALL_HREF} primary icon={<IconPlayerPlayFilled size={16} />}>
                                Resume
                            </CardButton>
                            <CardButton href={`${FLEETFALL_HREF}?new=1`} icon={<IconPlus size={16} stroke={2.4} />}>
                                New game
                            </CardButton>
                        </>
                    ) : (
                        <CardButton href={`${FLEETFALL_HREF}?new=1`} primary icon={<IconPlayerPlayFilled size={16} />}>
                            Play
                        </CardButton>
                    )}
                </Box>
            </Box>
        </Box>
    )
}

function CardButton({
    href,
    primary,
    icon,
    children,
}: {
    href: string
    primary?: boolean
    icon: React.ReactNode
    children: React.ReactNode
}) {
    return (
        <Box
            component={Link}
            href={href}
            sx={{
                flex: 1,
                height: 40,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.75,
                borderRadius: '4px',
                textDecoration: 'none',
                fontSize: 14,
                fontWeight: 700,
                color: colors.primaryBlack,
                backgroundColor: primary ? colors.primaryYellow : colors.primaryWhite,
                ...hardShadow,
                ...pressShadowSx,
            }}>
            {icon}
            {children}
        </Box>
    )
}
