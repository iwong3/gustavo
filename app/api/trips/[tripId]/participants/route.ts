import { NextRequest, NextResponse } from 'next/server'
import pool from '@/lib/db'
import { withAuditUser } from '@/lib/db-audit'
import { requireAuthWithUserId } from '@/lib/api-helpers'
import { getUserTripRole, canEditTrip, canManageRoles } from '@/lib/permissions'

type RouteParams = { params: Promise<{ tripId: string }> }

const GRANTABLE_ROLES = new Set(['admin', 'editor', 'viewer'])

// ── POST: Add participant to trip ──

export async function POST(request: NextRequest, { params }: RouteParams) {
    const { tripId } = await params
    const id = parseInt(tripId, 10)
    if (isNaN(id)) {
        return NextResponse.json({ error: 'Invalid trip ID' }, { status: 400 })
    }

    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const currentUserId = authUser.userId

    const { role: currentRole } = await getUserTripRole(currentUserId, id)
    if (!canEditTrip(currentRole, authUser.isAdmin)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: { userId: number; role?: string } = await request.json()
    if (!body.userId) {
        return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
    }

    // Get trip creator's default participant role
    const prefsRes = await pool.query(
        `SELECT u.default_participant_role FROM trips t JOIN users u ON t.created_by = u.id WHERE t.id = $1`,
        [id]
    )
    const defaultRole = body.role ?? prefsRes.rows[0]?.default_participant_role ?? 'viewer'
    // Never a second owner; granting admin is role management (owner/admin only)
    if (!GRANTABLE_ROLES.has(defaultRole)) {
        return NextResponse.json({ error: 'Role must be "admin", "editor", or "viewer"' }, { status: 400 })
    }
    if (defaultRole === 'admin' && !canManageRoles(currentRole, authUser.isAdmin)) {
        return NextResponse.json({ error: 'Only the owner or an admin can add an admin' }, { status: 403 })
    }

    try {
        await withAuditUser(currentUserId, async (client) => {
            // Check if already a participant (including soft-removed)
            const existing = await client.query(
                'SELECT id, left_at FROM trip_participants WHERE trip_id = $1 AND user_id = $2',
                [id, body.userId]
            )

            if (existing.rows.length > 0) {
                if (existing.rows[0].left_at) {
                    // Re-add: clear left_at, set role
                    await client.query(
                        'UPDATE trip_participants SET left_at = NULL, role = $2 WHERE id = $1',
                        [existing.rows[0].id, defaultRole]
                    )
                }
                // Already active — no-op
            } else {
                await client.query(
                    'INSERT INTO trip_participants (trip_id, user_id, role) VALUES ($1, $2, $3)',
                    [id, body.userId, defaultRole]
                )
            }
        })

        return NextResponse.json({ success: true }, { status: 201 })
    } catch (err) {
        console.error('Error adding participant:', err)
        return NextResponse.json({ error: 'Failed to add participant' }, { status: 500 })
    }
}

// ── DELETE: Remove participant from trip (set left_at) ──

/** Refused: the person is still on this trip's expenses or payments (409). */
class StillOnTripError extends Error {}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
    const { tripId } = await params
    const id = parseInt(tripId, 10)
    if (isNaN(id)) {
        return NextResponse.json({ error: 'Invalid trip ID' }, { status: 400 })
    }

    const authUser = await requireAuthWithUserId()
    if (!authUser) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const currentUserId = authUser.userId

    const { role: currentRole } = await getUserTripRole(currentUserId, id)
    if (!canEditTrip(currentRole, authUser.isAdmin)) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const body: { userId: number } = await request.json()
    if (!body.userId) {
        return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
    }

    try {
        await withAuditUser(currentUserId, async (client) => {
            // The owner can't be removed; removing an admin is role
            // management (owner/admin only). Row-locked so a concurrent role
            // change can't slip past the check.
            const target = await client.query(
                `SELECT role FROM trip_participants
                 WHERE trip_id = $1 AND user_id = $2 AND left_at IS NULL
                 FOR UPDATE`,
                [id, body.userId]
            )
            if (target.rows.length === 0) throw new Error('NOT_FOUND')
            const targetRole = target.rows[0].role
            if (targetRole === 'owner') throw new Error('OWNER')
            if (targetRole === 'admin' && !canManageRoles(currentRole, authUser.isAdmin)) {
                throw new Error('ADMIN')
            }
            // Someone on this trip's expenses can't leave it: debts only count
            // current participants, so what they owe or are owed would vanish
            // from the debts page (and they couldn't be paid back in the app)
            const onExpenses = await client.query(
                `SELECT COUNT(*)::int AS count, MAX(split_part(u.name, ' ', 1)) AS first_name
                 FROM expenses e
                 JOIN users u ON u.id = $2
                 WHERE e.trip_id = $1 AND e.deleted_at IS NULL
                   AND (e.paid_by = $2 OR EXISTS (
                       SELECT 1 FROM expense_participants ep
                       WHERE ep.expense_id = e.id AND ep.user_id = $2
                   ))`,
                [id, body.userId]
            )
            const { count, first_name } = onExpenses.rows[0]
            if (count > 0) {
                throw new StillOnTripError(
                    `${first_name || 'This person'} is on ${count === 1 ? '1 expense' : `${count} expenses`} in this trip. Take them off ${count === 1 ? 'it' : 'those'} first, or their debts would drop off the debts page.`
                )
            }

            // Same for recorded payments: only their half would drop out,
            // leaving whoever they paid (or were paid by) out of balance
            const onPayments = await client.query(
                `SELECT COUNT(*)::int AS count, MAX(split_part(u.name, ' ', 1)) AS first_name
                 FROM settlements s
                 JOIN users u ON u.id = $2
                 WHERE s.trip_id = $1 AND s.deleted_at IS NULL
                   AND (s.from_user_id = $2 OR s.to_user_id = $2)`,
                [id, body.userId]
            )
            const payments = onPayments.rows[0]
            if (payments.count > 0) {
                throw new StillOnTripError(
                    `${payments.first_name || 'This person'} has ${payments.count === 1 ? 'a recorded payment' : `${payments.count} recorded payments`} on this trip. Undo ${payments.count === 1 ? 'it' : 'them'} on the debts page first.`
                )
            }

            await client.query(
                `UPDATE trip_participants SET left_at = NOW()
                 WHERE trip_id = $1 AND user_id = $2 AND left_at IS NULL`,
                [id, body.userId]
            )
        })

        return NextResponse.json({ success: true })
    } catch (err) {
        if (err instanceof StillOnTripError) {
            return NextResponse.json({ error: err.message }, { status: 409 })
        }
        if (err instanceof Error && err.message === 'NOT_FOUND') {
            return NextResponse.json({ error: 'Participant not found' }, { status: 404 })
        }
        if (err instanceof Error && err.message === 'OWNER') {
            return NextResponse.json({ error: "The trip's owner can't be removed" }, { status: 403 })
        }
        if (err instanceof Error && err.message === 'ADMIN') {
            return NextResponse.json({ error: 'Only the owner or an admin can remove an admin' }, { status: 403 })
        }
        console.error('Error removing participant:', err)
        return NextResponse.json({ error: 'Failed to remove participant' }, { status: 500 })
    }
}
