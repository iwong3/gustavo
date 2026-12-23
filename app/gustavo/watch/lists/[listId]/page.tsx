'use client'

import { useParams } from 'next/navigation'

import { WatchListView } from 'components/watch/watch-list-view'

export default function WatchListPage() {
    const { listId } = useParams<{ listId: string }>()
    return <WatchListView key={listId} listId={listId} />
}
