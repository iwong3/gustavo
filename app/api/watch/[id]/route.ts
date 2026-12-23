import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { removeTitle, setTitleState } from '@/lib/watch/lists'
import { isRowId, parseWatchState } from '@/lib/watch/state'

type Params = { params: Promise<{ id: string }> }

/** Set the whole state: status, watched date, progress. Watched also lands on
 *  the person's other lists, unless `onlyHere`. */
export async function PUT(request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const body = await request.json().catch(() => null)
    const state = parseWatchState(body)
    if (!isRowId(id) || !state) return NextResponse.json({ error: 'Invalid update' }, { status: 400 })

    const updated = await withAuditUser(authUser.userId, (client) =>
        setTitleState(client, authUser.userId, id, state, body.onlyHere === true)
    )
    if (!updated) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true })
}

export async function DELETE(_request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await params
    const deleted = isRowId(id) && (await withAuditUser(authUser.userId, (client) => removeTitle(client, authUser.userId, id)))
    if (!deleted) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ success: true })
}
