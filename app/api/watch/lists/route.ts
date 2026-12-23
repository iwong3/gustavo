import { NextRequest, NextResponse } from 'next/server'

import { requireAuthWithUserId } from '@/lib/api-helpers'
import { withAuditUser } from '@/lib/db-audit'
import { createList } from '@/lib/watch/lists'
import { parseListInput } from '@/lib/watch/state'

/** Create a list, with you as its owner: { name, visibility, color, participants }. */
export async function POST(request: NextRequest) {
    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const input = parseListInput(await request.json().catch(() => null))
    if (!input) return NextResponse.json({ error: 'Invalid list' }, { status: 400 })

    const id = await withAuditUser(authUser.userId, (client) => createList(client, authUser.userId, input))
    return NextResponse.json({ id }, { status: 201 })
}
