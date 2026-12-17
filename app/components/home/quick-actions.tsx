'use client'

/**
 * TravelCardButton — Home's one-tap Add expense, dressed as the thing you
 * pay with on a trip: a butter-yellow travel card with a silver chip and
 * contactless waves. "+ ADD EXPENSE" embossed on the first line; where the
 * cardholder's name would be, the trip and when it is ("TOKYO · DAY 4/12",
 * "IN 12 DAYS").
 *
 * Presentational + gallery-importable.
 */
import { Box } from '@mui/material'
import { IconPlus } from '@tabler/icons-react'
import Link from 'next/link'

import { colors, pressShadowSx } from '@/lib/colors'

const HEIGHT = 58
const MONO = 'var(--font-mono, monospace)'
// A step paler than primaryYellow, so the card sits apart from the pass header above it
const BUTTER = '#fbe3a9'
// Soft sheen in the top-right corner, like light catching a plastic card
const SHEEN =
    'radial-gradient(140px 70px at 88% 0, rgba(255,255,255,0.55), transparent 70%)'
// Silver contact pad: a cross of contact lines over a brushed gradient
const CHIP_LINE = 'rgba(9,4,1,0.3)'
const CHIP_BG = [
    `linear-gradient(90deg, transparent 45%, ${CHIP_LINE} 45% 55%, transparent 55%)`,
    `linear-gradient(0deg, transparent 45%, ${CHIP_LINE} 45% 55%, transparent 55%)`,
    'linear-gradient(135deg, #f4f5f6, #c3c7cc 55%, #9da3aa)',
].join(', ')

function Contactless() {
    return (
        <Box
            component="svg"
            viewBox="0 0 24 24"
            aria-hidden
            sx={{ width: 22, height: 22, flexShrink: 0, marginLeft: 'auto' }}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round">
            <path d="M8 8.5a5 5 0 0 1 0 7" />
            <path d="M11.5 6a9 9 0 0 1 0 12" />
            <path d="M15 3.5a13 13 0 0 1 0 17" />
        </Box>
    )
}

export function TravelCardButton({
    href,
    tripName,
    tripWhen,
}: {
    href: string
    tripName: string
    /** When the trip is, board-style: "IN 12 DAYS", "DAY 3/13", "TOMORROW". */
    tripWhen: string
}) {
    return (
        <Box
            component={Link}
            href={href}
            aria-label={`Add expense to ${tripName}`}
            sx={{
                height: HEIGHT,
                display: 'flex',
                alignItems: 'center',
                gap: 1.5,
                paddingX: '14px',
                minWidth: 0,
                color: colors.primaryBlack,
                textDecoration: 'none',
                background: `${SHEEN}, ${BUTTER}`,
                border: `1px solid ${colors.primaryBlack}`,
                borderRadius: '10px',
                boxShadow: `2px 2px 0 ${colors.primaryBlack}`,
                ...pressShadowSx,
            }}>
            <Box
                aria-hidden
                sx={{
                    width: 30,
                    height: 22,
                    flexShrink: 0,
                    borderRadius: '4px',
                    border: `1px solid ${colors.primaryBlack}`,
                    background: CHIP_BG,
                }}
            />
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    minWidth: 0,
                }}>
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 0.75,
                        fontSize: 14,
                        fontWeight: 800,
                        letterSpacing: '0.08em',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                        textShadow: '0 1px 0 rgba(255,255,255,0.55)',
                    }}>
                    <IconPlus size={14} stroke={3} />
                    ADD EXPENSE
                </Box>
                {/* Where the cardholder's name goes: trip, then when */}
                <Box
                    sx={{
                        display: 'flex',
                        gap: 0.75,
                        minWidth: 0,
                        fontFamily: MONO,
                        fontSize: 10,
                        fontWeight: 600,
                        letterSpacing: '0.14em',
                        lineHeight: 1.3,
                        textTransform: 'uppercase',
                        color: colors.primaryBrown,
                        whiteSpace: 'nowrap',
                    }}>
                    <Box
                        component="span"
                        sx={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            minWidth: 0,
                        }}>
                        {tripName}
                    </Box>
                    <Box component="span" aria-hidden sx={{ flexShrink: 0 }}>
                        ·
                    </Box>
                    <Box component="span" sx={{ flexShrink: 0 }}>
                        {tripWhen}
                    </Box>
                </Box>
            </Box>
            <Contactless />
        </Box>
    )
}
