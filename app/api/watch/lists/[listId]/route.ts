import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { deleteList, type ListWrite, updateList } from '@/lib/watch/lists'
import { isRowId, parseListInput } from '@/lib/watch/state'

type Params = { params: Promise<{ listId: string }> }

function answer(result: ListWrite) {
    if (result === 'ok') return NextResponse.json({ success: true })
    if (result === 'not_found') return NextResponse.json({ error: 'List not found' }, { status: 404 })
    if (result === 'forbidden') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    return NextResponse.json({ error: 'conflict', message: 'This list was changed by someone else.' }, { status: 409 })
}

/** The whole form: { name, visibility, participants, expectedUpdatedAt }. */
export async function PUT(request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { listId } = await params
    const body = await request.json().catch(() => null)
    const input = parseListInput(body)
    const token = body?.expectedUpdatedAt
    if (!isRowId(listId) || !input || typeof token !== 'string' || Number.isNaN(Date.parse(token))) {
        return NextResponse.json({ error: 'Invalid list' }, { status: 400 })
    }
    return answer(await withAuditUser(authUser.userId, (client) => updateList(client, authUser.userId, listId, input, token)))
}

export async function DELETE(_request: NextRequest, { params }: Params) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { listId } = await params
    if (!isRowId(listId)) return answer('not_found')
    return answer(await withAuditUser(authUser.userId, (client) => deleteList(client, authUser.userId, listId)))
}
