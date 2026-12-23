/**
 * The settle and remove-participant routes' guards, against the local docker
 * Postgres. Auth is mocked, and both routes run on one connection inside a
 * transaction that is rolled back, so no app data changes.
 */
import { NextRequest } from 'next/server'
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ db: null as unknown as PoolClient, userId: 0 }))
vi.mock('@/lib/db', () => ({ default: { query: (sql: string, args?: unknown[]) => h.db.query(sql, args) } }))
vi.mock('@/lib/db-audit', () => ({
    withAuditUser: (_userId: number, fn: (c: PoolClient) => Promise<unknown>) => fn(h.db),
}))
vi.mock('@/lib/api-helpers', () => ({
    requireAuthWithUserId: async () => ({ userId: h.userId, isAdmin: false }),
}))

import { DELETE } from '../app/api/trips/[tripId]/participants/route'
import { POST } from '../app/api/trips/[tripId]/settlements/route'

const pool = new Pool({
    connectionString:
        process.env.TEST_DATABASE_URL ?? 'postgres://gus:yellow_shirt_dev@localhost:5432/gustavo_dev',
})
let trip: string
let ann: string
let bob: string
let cat: string
let dan: string

const send = (method: string, body: unknown) =>
    [
        new NextRequest('http://localhost/api', { method, body: JSON.stringify(body) }),
        { params: Promise.resolve({ tripId: trip }) },
    ] as const
const settle = (from: string, to: string, seenPaymentIds?: string[]) =>
    POST(...send('POST', { fromUserId: from, toUserId: to, amountUsd: 20, plan: 'fewest', seenPaymentIds }))
const count = async () =>
    (await h.db.query('SELECT count(*)::int AS n FROM settlements WHERE trip_id = $1', [trip])).rows[0].n

beforeAll(async () => {
    h.db = await pool.connect()
    await h.db.query('BEGIN')
    const addUser = async (name: string) =>
        (await h.db.query('INSERT INTO users (name, email) VALUES ($1, $2) RETURNING id', [name, `${name}@guards.test`]))
            .rows[0].id as string
    ann = await addUser('Ann')
    bob = await addUser('Bob')
    cat = await addUser('Cat')
    dan = await addUser('Dan')
    trip = (
        await h.db.query(
            `INSERT INTO trips (name, slug, start_date, created_by, currency)
             VALUES ('Guards', 'guards-test-trip', '2026-01-01', $1, 'USD') RETURNING id`,
            [ann]
        )
    ).rows[0].id
    for (const [user, role] of [[ann, 'owner'], [bob, 'viewer'], [cat, 'viewer'], [dan, 'viewer']]) {
        await h.db.query('INSERT INTO trip_participants (trip_id, user_id, role) VALUES ($1, $2, $3)', [trip, user, role])
    }
    h.userId = Number(ann)
    await h.db.query('SAVEPOINT clean')
})
beforeEach(() => h.db.query('ROLLBACK TO SAVEPOINT clean'))
afterAll(async () => {
    await h.db?.query('ROLLBACK')
    h.db?.release()
    await pool.end()
})

describe('settling', () => {
    it('refuses the same debt settled from a second, stale screen', async () => {
        expect((await settle(bob, ann, [])).status).toBe(201)
        expect((await settle(bob, ann, [])).status).toBe(409)
        expect(await count()).toBe(1)
    })
    it('allows another payment once the first has been seen', async () => {
        const { id } = await (await settle(bob, ann, [])).json()
        expect((await settle(bob, ann, [String(id)])).status).toBe(201)
    })
    it('ignores payments between other people', async () => {
        await settle(bob, ann, [])
        expect((await settle(cat, dan, [])).status).toBe(201)
    })
    it('refuses when a payment it saw has been undone', async () => {
        const { id } = await (await settle(bob, ann, [])).json()
        await h.db.query('UPDATE settlements SET deleted_at = NOW() WHERE id = $1', [id])
        expect((await settle(bob, ann, [String(id)])).status).toBe(409)
    })
    it('still accepts an older app version that sends no list', async () => {
        await settle(bob, ann, [])
        expect((await settle(bob, ann)).status).toBe(201)
    })
})

describe('removing someone', () => {
    it('refuses while they have a live payment, then allows it', async () => {
        await settle(bob, ann, [])
        const refused = await DELETE(...send('DELETE', { userId: bob }))
        expect(refused.status).toBe(409)
        expect((await refused.json()).error).toContain('Bob has a recorded payment')
        await h.db.query('UPDATE settlements SET deleted_at = NOW() WHERE trip_id = $1', [trip])
        expect((await DELETE(...send('DELETE', { userId: bob }))).status).toBe(200)
    })
})
