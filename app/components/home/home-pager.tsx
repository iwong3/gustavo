'use client'

/**
 * HomePager — Home's two pages side by side, Trips on the left and Health on
 * the right (the tab bar's order); swipe sideways to move between them. The
 * header's rail (HomeSideRail) shows where you are and switches on tap. Which
 * page is showing lives in useHomePagerStore. The swiping itself is the
 * shared SidePager.
 */
import type { ReactNode } from 'react'

import SidePager from 'components/side-pager/side-pager'

import { type HomeSide, useHomePagerStore } from './home-pager-store'

const SIDES = ['trips', 'health'] as const satisfies readonly [HomeSide, HomeSide]

export default function HomePager({ trips, health }: { trips: ReactNode; health: ReactNode }) {
    return (
        <SidePager
            store={useHomePagerStore}
            sides={SIDES}
            pages={[trips, health]}
            // HomeLayout's horizontal padding (theme units) and top padding (px)
            padX={4}
            topGap={8}
        />
    )
}
