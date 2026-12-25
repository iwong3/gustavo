'use client'

/**
 * SideRail — the header's switch between a page's two sides (SidePager): a
 * small pill with each side's icon, the current side's cell filled yellow
 * and showing its name. It follows a swipe frame by frame (the fill and name
 * cross-fade, the name's width grows and shrinks) and switches sides on tap —
 * anywhere on the pill, not just the other cell (the inactive one is small).
 *
 * Swipe progress arrives through a store subscription and is written to a
 * CSS variable (--p: 0 = first side, 1 = second), so a swipe never
 * re-renders this; every cell's look is computed from it in CSS.
 */
import { Box } from '@mui/material'
import type { Icon } from '@tabler/icons-react'
import { useEffect, useRef } from 'react'

import { colors, hardShadow, pressShadowSx, watchColors } from '@/lib/colors'
import { DIAMOND_LINE, plaqueSx } from 'components/watch/sign-line'

import type { SidePagerStore } from './side-pager-store'

/** The rail's height — header buttons beside it match it (TripsMapButton). */
export const RAIL_HEIGHT = 32
const EASE = '280ms cubic-bezier(0.22, 1, 0.36, 1)'

export type RailCell<S extends string> = { side: S; label: string; Icon: Icon }

export function SideRail<S extends string>({
    store,
    cells,
    ariaLabel,
    signFont,
}: {
    store: SidePagerStore<S>
    /** The two sides, left then right (the pager's order). */
    cells: readonly [RailCell<S>, RailCell<S>]
    ariaLabel: string
    /** Watch's lettering: the switch is a red plaque, a brass line under the
     *  name of the side you're on, and the other side just its icon. */
    signFont?: string
}) {
    const sign = signFont !== undefined
    const side = store((st) => st.side) ?? cells[0].side
    const setSide = store((st) => st.setSide)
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
        apply(store.getState())
        return store.subscribe(apply)
    }, [store])

    return (
        <Box
            ref={rootRef}
            role="tablist"
            aria-label={ariaLabel}
            // A tap anywhere on the pill switches to the other side
            onClick={() => setSide(side === cells[0].side ? cells[1].side : cells[0].side)}
            sx={{
                'display': 'flex',
                'flexShrink': 0,
                'height': RAIL_HEIGHT,
                'marginLeft': 1,
                ...hardShadow,
                'borderRadius': 999,
                // The active fill runs to the border — no inner ring of white
                'overflow': 'hidden',
                'backgroundColor': colors.primaryWhite,
                ...(sign && { ...plaqueSx(), paddingX: '6px', marginLeft: '14px' }),
                'cursor': 'pointer',
                // A tap anywhere flips sides, so the whole pill sinks into its shadow
                ...pressShadowSx,
                // How close the swipe is to each cell's side (1 = on it)
                '--k0': 'calc(1 - var(--p, 0))',
                '--k1': 'var(--p, 0)',
                // Following a finger: no easing, or the rail lags behind
                '&[data-dragging="true"] *': { transition: 'none !important' },
            }}>
            {cells.map(({ side: cellSide, label, Icon }, i) => {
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
                            'paddingX': sign ? '7px' : '9px',
                            'border': 'none',
                            'borderRadius': 999,
                            'background': 'none',
                            'cursor': 'pointer',
                            'color': sign ? watchColors.signName : colors.primaryBlack,
                            // The fill: fades in as its side arrives
                            '&::before': {
                                content: '""',
                                position: 'absolute',
                                inset: 0,
                                borderRadius: 'inherit',
                                backgroundColor: colors.primaryYellow,
                                opacity: k,
                                transition: `opacity ${EASE}`,
                                ...(sign && { inset: 'auto 7px 6px', height: 7, borderRadius: 0, background: DIAMOND_LINE }),
                            },
                            '& > *': { position: 'relative' },
                            '& svg': sign
                                // The name takes the icon's place, one mostly gone before the other shows
                                ? {
                                    flexShrink: 0,
                                    color: watchColors.dockName,
                                    opacity: `calc(1 - 1.7 * ${k})`,
                                    marginRight: `calc(${k} * -17px)`,
                                    transition: `opacity ${EASE}, margin-right ${EASE}`,
                                }
                                : { opacity: `calc(0.45 + 0.55 * ${k})`, transition: `opacity ${EASE}` },
                        }}>
                        <Icon size={sign ? 17 : 15} stroke={sign ? 2 : 2.2} />
                        <Box
                            component="span"
                            data-rail-label
                            aria-hidden
                            sx={{
                                overflow: 'hidden',
                                whiteSpace: 'nowrap',
                                maxWidth: `calc(${k} * var(--w, 48px))`,
                                marginLeft: sign ? 0 : `calc(${k} * 5px)`,
                                opacity: k,
                                fontSize: 10,
                                fontWeight: 800,
                                letterSpacing: '0.12em',
                                textTransform: 'uppercase',
                                lineHeight: 1,
                                ...(sign && {
                                    fontFamily: signFont,
                                    opacity: `calc(1.7 * ${k} - 0.7)`,
                                    fontSize: 13,
                                    fontWeight: 400,
                                    letterSpacing: 0,
                                    textTransform: 'none',
                                    lineHeight: 1.3,
                                    // Room for the line under it
                                    paddingBottom: '5px',
                                }),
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
