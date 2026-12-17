'use client'

/**
 * HomeSideRail — the header's switch between Home's two pages (HomePager):
 * a small pill with the Trips and Health icons, the current page's cell
 * filled yellow and showing its name. It follows a swipe frame by frame
 * (the fill and name cross-fade, the name's width grows and shrinks) and
 * switches pages on tap — anywhere on the pill, not just the other cell (the
 * inactive one is small). Hidden until you have a Health page.
 *
 * Swipe progress arrives through a store subscription and is written to a
 * CSS variable (--p: 0 = Trips, 1 = Health), so a swipe never re-renders
 * this; every cell's look is computed from it in CSS. Same icons as the
 * tab bar.
 */
import { Box } from '@mui/material'
import { IconHeartbeat, IconPlaneDeparture } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'

import { colors } from '@/lib/colors'
import { type HomeSide, useHomePagerStore } from './home-pager-store'

const CELLS: { side: HomeSide; label: string; Icon: typeof IconPlaneDeparture }[] = [
    { side: 'trips', label: 'Trips', Icon: IconPlaneDeparture },
    { side: 'health', label: 'Health', Icon: IconHeartbeat },
]
const HEIGHT = 32
const EASE = '280ms cubic-bezier(0.22, 1, 0.36, 1)'

export function HomeSideRail() {
    const hasHealth = useHomePagerStore((st) => st.hasHealth)
    const side = useHomePagerStore((st) => st.side) ?? 'trips'
    const setSide = useHomePagerStore((st) => st.setSide)
    const rootRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        const el = rootRef.current
        if (!el) return
        // Each name's full width, for its grow/shrink (fonts can land late)
        const measure = () =>
            el.querySelectorAll<HTMLElement>('[data-rail-label]').forEach((label) => {
                label.style.setProperty('--w', `${label.scrollWidth + 1}px`)
            })
        measure()
        void document.fonts?.ready.then(measure)
        const apply = ({ progress, dragging }: { progress: number; dragging: boolean }) => {
            el.style.setProperty('--p', String(progress))
            el.dataset.dragging = dragging ? 'true' : 'false'
        }
        apply(useHomePagerStore.getState())
        return useHomePagerStore.subscribe(apply)
    }, [hasHealth])

    if (!hasHealth) return null
    return (
        <Box
            ref={rootRef}
            role="tablist"
            aria-label="Home page"
            // A tap anywhere on the pill switches to the other page
            onClick={() => setSide(side === 'trips' ? 'health' : 'trips')}
            sx={{
                'display': 'flex',
                'flexShrink': 0,
                'height': HEIGHT,
                'marginLeft': 1,
                'border': `1px solid ${colors.primaryBlack}`,
                'borderRadius': 999,
                // The active fill runs to the border — no inner ring of white
                'overflow': 'hidden',
                'backgroundColor': colors.primaryWhite,
                'cursor': 'pointer',
                // How close the swipe is to each cell's page (1 = on it)
                '--k0': 'calc(1 - var(--p, 0))',
                '--k1': 'var(--p, 0)',
                // Following a finger: no easing, or the rail lags behind
                '&[data-dragging="true"] *': { transition: 'none !important' },
            }}>
            {CELLS.map(({ side: cellSide, label, Icon }, i) => {
                const k = `var(--k${i})`
                return (
                    <Box
                        key={cellSide}
                        component="button"
                        type="button"
                        role="tab"
                        aria-selected={side === cellSide}
                        aria-label={label}
                        sx={{
                            'position': 'relative',
                            'display': 'flex',
                            'alignItems': 'center',
                            'paddingX': '9px',
                            'border': 'none',
                            'borderRadius': 999,
                            'background': 'none',
                            'cursor': 'pointer',
                            'color': colors.primaryBlack,
                            // The fill: fades in as its page arrives
                            '&::before': {
                                content: '""',
                                position: 'absolute',
                                inset: 0,
                                borderRadius: 'inherit',
                                backgroundColor: colors.primaryYellow,
                                opacity: k,
                                transition: `opacity ${EASE}`,
                            },
                            '& > *': { position: 'relative' },
                            '& svg': { opacity: `calc(0.45 + 0.55 * ${k})`, transition: `opacity ${EASE}` },
                            '&:active svg': { transform: 'scale(0.9)' },
                        }}>
                        <Icon size={15} stroke={2.2} />
                        <Box
                            component="span"
                            data-rail-label
                            aria-hidden
                            sx={{
                                overflow: 'hidden',
                                whiteSpace: 'nowrap',
                                maxWidth: `calc(${k} * var(--w, 48px))`,
                                marginLeft: `calc(${k} * 5px)`,
                                opacity: k,
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.12em',
                                textTransform: 'uppercase',
                                lineHeight: 1,
                                transition: `max-width ${EASE}, margin-left ${EASE}, opacity ${EASE}`,
                            }}>
                            {label}
                        </Box>
                    </Box>
                )
            })}
        </Box>
    )
}
