import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { parseWatchState } from '@/lib/watch/state'

type Params = { params: Promise<{ id: string }> }

const isId = (id: string) => /^\d{1,18}$/.test(id)

/** Set the whole state: status, rating, watched date, progress. */
export async function PUT(request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const state = parseWatchState(await request.json().catch(() => null))
    if (!isId(id) || !state) return NextResponse.json({ error: 'Invalid update' }, { status: 400 })

    const updated = await withAuditUser(authUser.userId, async (client) => {
        const res = await client.query(
            `UPDATE watchlist_items
             SET status = $3, rating = $4, watched_on = $5, progress_season = $6, progress_episode = $7
             WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
            [
                id, authUser.userId, state.status, state.rating, state.watchedOn,
                state.progress?.season ?? null, state.progress?.episode ?? null,
            ]
        )
        return res.rowCount
    })
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    if (!isId(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const deleted = await withAuditUser(authUser.userId, async (client) => {
        const res = await client.query(
            `UPDATE watchlist_items SET deleted_at = now()
             WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
            [id, authUser.userId]
        )
        return res.rowCount
    })
    if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true })
}
