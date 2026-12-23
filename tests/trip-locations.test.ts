/**
 * findOrAddLocation against the local docker Postgres, inside a transaction
 * that is rolled back, so no app data changes.
 */
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { findOrAddLocation } from '../lib/trip-locations'

const pool = new Pool({
    connectionString:
        process.env.TEST_DATABASE_URL ?? 'postgres://gus:yellow_shirt_dev@localhost:5432/gustavo_dev',
})
let db: PoolClient
let trip: number

beforeAll(async () => {
    db = await pool.connect()
    await db.query('BEGIN')
    const user = await db.query(
        "INSERT INTO users (name, email) VALUES ('Loc', 'loc@locations.test') RETURNING id"
    )
    const res = await db.query(
        `INSERT INTO trips (name, slug, start_date, created_by, currency)
         VALUES ('Locations', 'locations-test-trip', '2026-01-01', $1, 'USD') RETURNING id`,
        [user.rows[0].id]
    )
    trip = Number(res.rows[0].id)
    await db.query('SAVEPOINT clean')
})
beforeEach(() => db.query('ROLLBACK TO SAVEPOINT clean'))
afterAll(async () => {
    await db?.query('ROLLBACK')
    db?.release()
    await pool.end()
})

const live = async () =>
    (await db.query('SELECT name FROM locations WHERE trip_id = $1 AND deleted_at IS NULL', [trip])).rows.map((r) => r.name)

describe('findOrAddLocation', () => {
    it('adds a city the trip does not have, once', async () => {
        const first = await findOrAddLocation(db, trip, 'Osaka')
        expect(await findOrAddLocation(db, trip, 'Osaka')).toBe(first)
        expect(await live()).toEqual(['Osaka'])
    })
    it('matches ignoring case and outer spaces', async () => {
        const first = await findOrAddLocation(db, trip, 'Osaka')
        expect(await findOrAddLocation(db, trip, ' osaka ')).toBe(first)
        expect(await live()).toEqual(['Osaka'])
    })
    it('brings back a deleted one instead of failing on its name', async () => {
        const first = await findOrAddLocation(db, trip, 'Osaka')
        await db.query('UPDATE locations SET deleted_at = NOW() WHERE id = $1', [first])
        expect(await findOrAddLocation(db, trip, 'Osaka')).toBe(first)
        expect(await live()).toEqual(['Osaka'])
    })
    it('ignores a blank name', async () => {
        expect(await findOrAddLocation(db, trip, '  ')).toBeNull()
    })
})
