'use client'

import { WatchListView } from 'components/watch/watch-list-view'

/** Watch opens on one list: the pinned one, else your Watchlist. */
export default function WatchPage() {
    return <WatchListView listId={null} />
}
