'use client'

/**
 * ReceiptButton — Home's one-tap Add expense, dressed as the thing it
 * records: a full-width till receipt with a torn zigzag bottom edge. "Add
 * expense" on the left; on the right, printed, the trip and when it is
 * ("TOKYO · DAY 4/12", "IN 12 DAYS").
 *
 * The outline + hard shadow are drop-shadow filters on a wrapper so they
 * follow the masked zigzag (box-shadow/border can't). Presentational +
 * gallery-importable.
 */
import { Box, Typography } from '@mui/material'
import { IconPlus } from '@tabler/icons-react'
import Link from 'next/link'

import { colors } from '@/lib/colors'

const HEIGHT = 50
const TEETH_H = 5
const MONO = 'var(--font-mono, monospace)'

// Outline = four 1px drop-shadows; then the signature 2px hard shadow
const OUTLINE = `drop-shadow(1px 0 0 ${colors.primaryBlack}) drop-shadow(-1px 0 0 ${colors.primaryBlack}) drop-shadow(0 1px 0 ${colors.primaryBlack}) drop-shadow(0 -1px 0 ${colors.primaryBlack})`
// Zigzag bottom edge: solid body above, a row of down-pointing teeth below
const ZIGZAG_MASK = `linear-gradient(#000 0 0) top / 100% calc(100% - ${TEETH_H}px) no-repeat, conic-gradient(from -45deg at bottom, #000 90deg, #0000 0) bottom / ${TEETH_H * 2}px ${TEETH_H}px repeat-x`

export function ReceiptButton({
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
                'display': 'block',
                'minWidth': 0,
                'color': colors.primaryBlack,
                'textDecoration': 'none',
                'filter': `${OUTLINE} drop-shadow(2px 2px 0 ${colors.primaryBlack})`,
                'transition': 'transform 0.1s, filter 0.1s',
                '&:active': { transform: 'translate(2px, 2px)', filter: OUTLINE },
            }}>
            <Box
                sx={{
                    height: HEIGHT,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1.5,
                    padding: `0 14px ${TEETH_H}px`,
                    backgroundColor: colors.primaryWhite,
                    borderRadius: '4px 4px 0 0',
                    mask: ZIGZAG_MASK,
                    WebkitMask: ZIGZAG_MASK,
                }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexShrink: 0 }}>
                    <IconPlus size={16} stroke={2.6} />
                    <Typography sx={{ fontSize: 15, fontWeight: 700, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                        Add expense
                    </Typography>
                </Box>
                {/* The printed line: trip, then when */}
                <Box
                    sx={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 0.75,
                        minWidth: 0,
                        fontFamily: MONO,
                        fontSize: 10.5,
                        fontWeight: 600,
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase',
                        color: colors.primaryBrown,
                        whiteSpace: 'nowrap',
                    }}>
                    <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                        {tripName}
                    </Box>
                    <Box component="span" aria-hidden sx={{ flexShrink: 0 }}>
                        ·
                    </Box>
                    <Box component="span" sx={{ flexShrink: 0, fontWeight: 700, color: colors.primaryBlack }}>
                        {tripWhen}
                    </Box>
                </Box>
            </Box>
        </Box>
    )
}
