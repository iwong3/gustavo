import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { setRating } from '@/lib/watch/lists'
import { parseRating, parseTitleRef } from '@/lib/watch/state'
import { ensureTitle } from '@/lib/watch/titles'

/** Your rating for a title, on every list: { mediaType, tmdbId, rating }. Null clears it. */
export async function PUT(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => null)
    const ref = parseTitleRef(body?.mediaType, body?.tmdbId)
    const rating = parseRating(body?.rating)
    if (!ref || rating === undefined) return NextResponse.json({ error: 'Invalid rating' }, { status: 400 })

    let titleId: string
    try {
        titleId = await ensureTitle(ref)
    } catch (err) {
        console.error('Rating a title failed:', err)
        return NextResponse.json({ error: "Couldn't load that title" }, { status: 502 })
    }
    await withAuditUser(authUser.userId, (client) => setRating(client, authUser.userId, titleId, rating))
    return NextResponse.json({ success: true })
}
