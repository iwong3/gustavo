'use client'

import { Box } from '@mui/material'
import { IconRefresh, IconX } from '@tabler/icons-react'
import { useEffect, useState } from 'react'

import { DOCK_SPACE } from '@/lib/bottom-dock'
import { colors, pressIconSx } from '@/lib/colors'
import { safeSide } from '@/lib/layout'

// Taps pass through for this long after the pill appears, so one that pops up
// under your finger mid-tap doesn't take the tap (same as ToastHost)
const ARM_MS = 450
const HEIGHT = 36

/**
 * "New version · Update" — a small capsule above the dock, shown by
 * AppUpdate when a new version has downloaded. Deliberately quiet: no
 * auto-dismiss, no blocking, never shown while a form is open. Tap Update to
 * switch now; × hides it (the update still lands on your next page change).
 *
 * position: fixed — render it portaled to document.body (never inside
 * #main-scroll, iOS clips it there), or inside a transformed box to pin it
 * to that box (gallery).
 */
export function UpdatePill({
    updating = false,
    onUpdate,
    onDismiss,
}: {
    updating?: boolean
    onUpdate: () => void
    onDismiss: () => void
}) {
    const [armed, setArmed] = useState(false)
    useEffect(() => {
        const t = setTimeout(() => setArmed(true), ARM_MS)
        return () => clearTimeout(t)
    }, [])

    return (
        <Box
            sx={{
                position: 'fixed',
                left: safeSide('left'),
                right: safeSide('right'),
                bottom: `calc(${DOCK_SPACE} + 12px)`,
                zIndex: 1400,
                display: 'flex',
                justifyContent: 'center',
                pointerEvents: 'none',
            }}>
            <Box
                role="status"
                sx={{
                    'pointerEvents': armed && !updating ? 'auto' : 'none',
                    'display': 'flex',
                    'alignItems': 'center',
                    'height': HEIGHT,
                    'backgroundColor': colors.primaryWhite,
                    'border': `1px solid ${colors.primaryBlack}`,
                    'borderRadius': `${HEIGHT / 2}px`,
                    'boxShadow': `2px 2px 0px ${colors.primaryBlack}`,
                    'overflow': 'hidden',
                    'animation': 'updatePillIn 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    '@keyframes updatePillIn': {
                        from: { opacity: 0, transform: 'translateY(10px)' },
                        to: { opacity: 1, transform: 'translateY(0)' },
                    },
                    '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
                }}>
                <Box
                    component="button"
                    type="button"
                    onClick={onUpdate}
                    sx={{
                        'display': 'flex',
                        'alignItems': 'center',
                        'gap': 0.75,
                        'height': '100%',
                        'pl': 1.5,
                        'pr': 1,
                        'border': 'none',
                        'background': 'none',
                        'font': 'inherit',
                        'fontSize': 13,
                        'fontWeight': 600,
                        'color': colors.primaryBlack,
                        'cursor': 'pointer',
                        'WebkitTapHighlightColor': 'transparent',
                        'transition': 'background-color 0.1s',
                        '&:active': { backgroundColor: colors.secondaryYellow },
                    }}>
                    <Box
                        component="span"
                        sx={{
                            'display': 'flex',
                            'flexShrink': 0,
                            'animation': updating ? 'updatePillSpin 0.8s linear infinite' : 'none',
                            '@keyframes updatePillSpin': { to: { transform: 'rotate(360deg)' } },
                        }}>
                        <IconRefresh size={15} stroke={2.25} />
                    </Box>
                    <Box component="span" sx={{ whiteSpace: 'nowrap' }}>
                        {updating ? 'Updating…' : 'New version'}
                    </Box>
                    {!updating && (
                        <Box
                            component="span"
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                height: 24,
                                px: 1,
                                borderRadius: '12px',
                                backgroundColor: colors.primaryYellow,
                                border: `1px solid ${colors.primaryBlack}`,
                                fontSize: 12,
                                fontWeight: 800,
                            }}>
                            Update
                        </Box>
                    )}
                </Box>
                {!updating && (
                    <>
                        <Box
                            sx={{
                                width: '1px',
                                alignSelf: 'stretch',
                                backgroundColor: colors.primaryBlack,
                                opacity: 0.2,
                            }}
                        />
                        <Box
                            component="button"
                            type="button"
                            aria-label="Hide"
                            onClick={onDismiss}
                            sx={{
                                ...pressIconSx,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: HEIGHT,
                                height: '100%',
                                border: 'none',
                                background: 'none',
                                color: colors.primaryBrown,
                                cursor: 'pointer',
                                WebkitTapHighlightColor: 'transparent',
                            }}>
                            <IconX size={15} stroke={2.25} />
                        </Box>
                    </>
                )}
            </Box>
        </Box>
    )
}
