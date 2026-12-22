import { after, NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { fetchWatchItems } from '@/lib/watch/items'
import { parseTitleRef, parseWatchState } from '@/lib/watch/state'
import { ensureTitle, refreshStaleTitles } from '@/lib/watch/titles'

/** The signed-in person's list. */
export async function GET() {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    after(refreshStaleTitles)
    return NextResponse.json(await fetchWatchItems(authUser.userId))
}

/** Save a title: { mediaType, tmdbId, state }. Already saved → that one, updated. */
export async function POST(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => null)
    const ref = parseTitleRef(body?.mediaType, body?.tmdbId)
    const state = parseWatchState(body?.state)
    if (!ref || !state) return NextResponse.json({ error: 'Invalid title' }, { status: 400 })

    let titleId: string
    try {
        titleId = await ensureTitle(ref)
    } catch (err) {
        console.error('Saving a title failed:', err)
        return NextResponse.json({ error: "Couldn't load that title" }, { status: 502 })
    }

    const id = await withAuditUser(authUser.userId, async (client) => {
        const res = await client.query(
            `INSERT INTO watchlist_items
                (user_id, title_id, status, rating, watched_on, progress_season, progress_episode)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (user_id, title_id) WHERE deleted_at IS NULL DO UPDATE SET
                status = EXCLUDED.status,
                rating = EXCLUDED.rating,
                watched_on = EXCLUDED.watched_on,
                progress_season = EXCLUDED.progress_season,
                progress_episode = EXCLUDED.progress_episode
             RETURNING id`,
            [
                authUser.userId, titleId, state.status, state.rating, state.watchedOn,
                state.progress?.season ?? null, state.progress?.episode ?? null,
            ]
        )
        return res.rows[0].id as string
    })
    const [item] = await fetchWatchItems(authUser.userId, id)
    return NextResponse.json(item)
}
