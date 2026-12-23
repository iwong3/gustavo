import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { pinList } from '@/lib/watch/lists'
import { isRowId } from '@/lib/watch/state'

/** The list Watch opens on: { listId }. Null = your Watchlist. */
export async function PUT(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => null)
    const listId = body?.listId
    if (listId !== null && !isRowId(listId)) return NextResponse.json({ error: 'Invalid list' }, { status: 400 })

    const pinned = await withAuditUser(authUser.userId, (client) => pinList(client, authUser.userId, listId))
    if (!pinned) return NextResponse.json({ error: 'List not found' }, { status: 404 })
    return NextResponse.json({ success: true })
}
