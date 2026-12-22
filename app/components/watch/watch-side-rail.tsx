'use client'

/** The header's To watch | Watched switch (the shared SideRail, as on Home). */
import { IconBookmark, IconChecks } from '@tabler/icons-react'

import { type RailCell, SideRail } from 'components/side-pager/side-rail'

import { useWatchViewStore, type WatchSide } from './watch-view-store'

const CELLS: readonly [RailCell<WatchSide>, RailCell<WatchSide>] = [
    { side: 'to_watch', label: 'To watch', Icon: IconBookmark },
    { side: 'watched', label: 'Watched', Icon: IconChecks },
]

export function WatchSideRail() {
    return <SideRail store={useWatchViewStore} cells={CELLS} ariaLabel="Watch page" />
}
