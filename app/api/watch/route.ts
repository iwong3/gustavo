import { after, NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import pool from '@/lib/db'
import { withAuditUser } from '@/lib/db-audit'
import { addTitle, ensureWatchlist, fetchEntry, fetchWatchData } from '@/lib/watch/lists'
import { isRowId, parseTitleRef, parseWatchState } from '@/lib/watch/state'
import { ensureTitle, refreshStaleTitles } from '@/lib/watch/titles'

/** Every list the signed-in person can see, with titles and ratings. */
export async function GET() {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    after(refreshStaleTitles)
    await ensureWatchlist(authUser.userId)
    return NextResponse.json(await fetchWatchData(pool, authUser.userId))
}

/** Add a title to a list: { listId, mediaType, tmdbId, state }. Already there → updated. */
export async function POST(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => null)
    const ref = parseTitleRef(body?.mediaType, body?.tmdbId)
    const state = parseWatchState(body?.state)
    if (!ref || !state || !isRowId(body.listId)) return NextResponse.json({ error: 'Invalid title' }, { status: 400 })

    let titleId: string
    try {
        titleId = await ensureTitle(ref)
    } catch (err) {
        console.error('Saving a title failed:', err)
        return NextResponse.json({ error: "Couldn't load that title" }, { status: 502 })
    }

    const id = await withAuditUser(authUser.userId, (client) => addTitle(client, authUser.userId, body.listId, titleId, state))
    if (!id) return NextResponse.json({ error: "You can't add to this list" }, { status: 403 })
    return NextResponse.json(await fetchEntry(pool, id))
}
