// watchlist_items reads. Server-only. Lists are private: every query is
// scoped to one user.

import pool from '@/lib/db'

import { mapTitle, TITLE_COLUMNS } from './titles'
import type { WatchItem } from './types'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapItem(r: any): WatchItem {
    return {
        id: r.id,
        status: r.status,
        rating: r.rating,
        watchedOn: r.watched_on,
        progress:
            r.progress_season !== null && r.progress_episode !== null
                ? { season: r.progress_season, episode: r.progress_episode }
                : null,
        createdAt: r.created_at,
        title: mapTitle(r),
    }
}

/** The person's saved titles, newest first — or just the one with `itemId`. */
export async function fetchWatchItems(userId: number, itemId?: string): Promise<WatchItem[]> {
    const res = await pool.query(
        `SELECT i.id, i.status, i.rating, to_char(i.watched_on, 'YYYY-MM-DD') AS watched_on,
                i.progress_season, i.progress_episode, i.created_at, ${TITLE_COLUMNS}
         FROM watchlist_items i
         JOIN media_titles t ON t.id = i.title_id
         WHERE i.user_id = $1 AND i.deleted_at IS NULL AND ($2::bigint IS NULL OR i.id = $2)
         ORDER BY i.created_at DESC, i.id DESC`,
        [userId, itemId ?? null]
    )
    return res.rows.map(mapItem)
}
