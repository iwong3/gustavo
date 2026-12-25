// Watch lists: reads, and the writes that need a permission check. Server-only.
// Writes take the transaction's client (withAuditUser) and check access inside
// it. They return false / null when the person may not do it, or it's gone.

import type { PoolClient } from 'pg'

import pool from '@/lib/db'
import { withAuditUser } from '@/lib/db-audit'
import { occTokensMatch } from '@/lib/occ'

import { canDeleteList, canEditTitles, canManageList, reachesOtherLists } from './data'
import { titleSlug } from './state'
import { mapTitle, TITLE_COLUMNS } from './titles'
import type { ListInput, ListRole, WatchData, WatchEntry, WatchRating, WatchState } from './types'

type Queryable = Pick<PoolClient, 'query'>

const ENTRY_COLUMNS = `i.id, i.list_id, i.status, to_char(i.watched_on, 'YYYY-MM-DD') AS watched_on,
    i.progress_season, i.progress_episode, i.watched_episodes, i.watch_again_at, i.created_at`

const EDIT_ROLES = `('owner', 'admin', 'editor')`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mapEntry = (r: any, slug: string): WatchEntry => ({
    id: String(r.id),
    listId: String(r.list_id),
    slug,
    status: r.status,
    watchedOn: r.watched_on,
    progress:
        r.progress_season !== null && r.progress_episode !== null && r.watched_episodes !== null
            ? { season: r.progress_season, episode: r.progress_episode, watched: r.watched_episodes }
            : null,
    againAt: r.watch_again_at && new Date(r.watch_again_at).toISOString(),
    createdAt: new Date(r.created_at).toISOString(),
})

/** Everyone gets a Watchlist the first time they open Watch. */
export async function ensureWatchlist(userId: number): Promise<void> {
    const { rowCount } = await pool.query(
        'SELECT 1 FROM watch_lists WHERE created_by = $1 AND is_builtin AND deleted_at IS NULL',
        [userId]
    )
    if (rowCount) return
    await withAuditUser(userId, async (client) => {
        const res = await client.query(
            `INSERT INTO watch_lists (name, is_builtin, created_by) VALUES ('Watchlist', true, $1)
             ON CONFLICT (created_by) WHERE is_builtin AND deleted_at IS NULL DO NOTHING
             RETURNING id`,
            [userId]
        )
        // Nothing back = another request just made it
        if (res.rows[0]) await addOwner(client, res.rows[0].id, userId)
    })
}

const addOwner = (client: Queryable, listId: string, userId: number) =>
    client.query("INSERT INTO watch_list_participants (list_id, user_id, role) VALUES ($1, $2, 'owner')", [listId, userId])

/** Every list the person can see, with its titles and its people's ratings. */
export async function fetchWatchData(db: Queryable, userId: number): Promise<WatchData> {
    const listsRes = await db.query(
        `SELECT l.id, l.name, l.is_builtin, l.visibility, l.color, l.created_at, l.updated_at, p.role,
                u.pinned_watch_list_id
         FROM watch_lists l
         JOIN users u ON u.id = $1
         LEFT JOIN watch_list_participants p ON p.list_id = l.id AND p.user_id = $1 AND p.left_at IS NULL
         WHERE l.deleted_at IS NULL AND (p.id IS NOT NULL OR l.visibility = 'all_users')
         ORDER BY l.created_at, l.id`,
        [userId]
    )
    const ids = listsRes.rows.map((l) => l.id)
    const peopleRes = await db.query(
        `SELECT p.list_id, p.role, u.id, split_part(u.name, ' ', 1) AS first_name, u.initials, u.icon_color
         FROM watch_list_participants p
         JOIN users u ON u.id = p.user_id
         WHERE p.list_id = ANY($1) AND p.left_at IS NULL
         ORDER BY (p.role = 'owner') DESC, u.name`,
        [ids]
    )
    const entriesRes = await db.query(
        `SELECT ${ENTRY_COLUMNS}, t.media_type, t.tmdb_id
         FROM watchlist_items i
         JOIN media_titles t ON t.id = i.title_id
         WHERE i.list_id = ANY($1) AND i.deleted_at IS NULL
         ORDER BY i.created_at DESC, i.id DESC`,
        [ids]
    )
    const titlesRes = await db.query(
        `SELECT ${TITLE_COLUMNS} FROM media_titles t
         WHERE t.id IN (SELECT title_id FROM watchlist_items WHERE list_id = ANY($1) AND deleted_at IS NULL)`,
        [ids]
    )
    // Yours, plus other people's for titles on a list of theirs you can see —
    // never one that only shows on a list hidden from you
    const ratingsRes = await db.query(
        `SELECT r.user_id, r.rating, t.media_type, t.tmdb_id
         FROM title_ratings r
         JOIN media_titles t ON t.id = r.title_id
         WHERE r.rating IS NOT NULL AND (r.user_id = $2 OR EXISTS (
             SELECT 1 FROM watchlist_items i
             JOIN watch_list_participants p ON p.list_id = i.list_id AND p.left_at IS NULL
             WHERE i.title_id = r.title_id AND i.deleted_at IS NULL
               AND i.list_id = ANY($1) AND p.user_id = r.user_id
         ))`,
        [ids, userId]
    )

    const slugOf = (r: { media_type: 'movie' | 'tv'; tmdb_id: number }) => titleSlug({ mediaType: r.media_type, tmdbId: r.tmdb_id })
    const pinned = listsRes.rows[0]?.pinned_watch_list_id ?? null
    return {
        userId: String(userId),
        pinnedId: pinned === null ? null : String(pinned),
        lists: listsRes.rows.map((l) => ({
            id: String(l.id),
            name: l.name,
            isBuiltin: l.is_builtin,
            visibility: l.visibility,
            color: l.color,
            createdAt: new Date(l.created_at).toISOString(),
            updatedAt: new Date(l.updated_at).toISOString(),
            role: l.role,
            participants: peopleRes.rows
                .filter((p) => String(p.list_id) === String(l.id))
                .map((p) => ({ id: String(p.id), firstName: p.first_name, initials: p.initials, iconColor: p.icon_color, role: p.role })),
        })),
        entries: entriesRes.rows.map((r) => mapEntry(r, slugOf(r))),
        titles: Object.fromEntries(titlesRes.rows.map((r) => [slugOf(r), mapTitle(r)])),
        ratings: ratingsRes.rows.map((r) => ({ userId: String(r.user_id), slug: slugOf(r), rating: r.rating })),
    }
}

type Access = { role: ListRole | null; isBuiltin: boolean; visible: boolean; updatedAt: Date }

async function listAccess(db: Queryable, userId: number, listId: string, lock = false): Promise<Access | null> {
    const { rows } = await db.query(
        `SELECT l.is_builtin, l.visibility, l.updated_at, p.role
         FROM watch_lists l
         LEFT JOIN watch_list_participants p ON p.list_id = l.id AND p.user_id = $1 AND p.left_at IS NULL
         WHERE l.id = $2 AND l.deleted_at IS NULL${lock ? ' FOR UPDATE OF l' : ''}`,
        [userId, listId]
    )
    const r = rows[0]
    return r
        ? { role: r.role, isBuiltin: r.is_builtin, visible: r.role !== null || r.visibility === 'all_users', updatedAt: r.updated_at }
        : null
}

// ── Titles on a list ──

const stateValues = ({ status, watchedOn, progress: p }: WatchState) => [
    status, watchedOn, p?.season ?? null, p?.episode ?? null, p && JSON.stringify(p.watched),
]

/** Only something watched can be wanted again. */
const againValue = ({ status, againAt }: WatchState) => (status === 'watched' && againAt) || null

/** A title is watched once, with one date: put it on the other lists this
 *  person can edit too, unless it's only part of a show. Wanting it again
 *  stays each list's own. */
async function spreadWatched(client: Queryable, userId: number, titleId: string, state: WatchState) {
    const { rows } = await client.query(`SELECT ${TITLE_COLUMNS} FROM media_titles t WHERE t.id = $1`, [titleId])
    if (!reachesOtherLists(state, mapTitle(rows[0]))) return
    await client.query(
        `UPDATE watchlist_items i
         SET status = $3, watched_on = $4, progress_season = $5, progress_episode = $6, watched_episodes = $7
         FROM watch_list_participants p, watch_lists l
         WHERE i.title_id = $2 AND i.deleted_at IS NULL
           AND l.id = i.list_id AND l.deleted_at IS NULL
           AND p.list_id = i.list_id AND p.user_id = $1 AND p.left_at IS NULL AND p.role IN ${EDIT_ROLES}
           AND (i.status, i.watched_on, i.progress_season, i.progress_episode, i.watched_episodes)
               IS DISTINCT FROM ($3::text, $4::date, $5::int, $6::int, $7::jsonb)`,
        [userId, titleId, ...stateValues(state)]
    )
}

/** Add a title (already there → set its state). Null = not allowed. */
export async function addTitle(
    client: Queryable, userId: number, listId: string, titleId: string, state: WatchState
): Promise<string | null> {
    const access = await listAccess(client, userId, listId)
    if (!access || !canEditTitles(access.role)) return null
    const res = await client.query(
        `INSERT INTO watchlist_items
            (list_id, title_id, added_by, status, watched_on, progress_season, progress_episode, watched_episodes, watch_again_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (list_id, title_id) WHERE deleted_at IS NULL DO UPDATE SET
            status = EXCLUDED.status,
            watched_on = EXCLUDED.watched_on,
            progress_season = EXCLUDED.progress_season,
            progress_episode = EXCLUDED.progress_episode,
            watched_episodes = EXCLUDED.watched_episodes,
            watch_again_at = EXCLUDED.watch_again_at
         RETURNING id`,
        [listId, titleId, userId, ...stateValues(state), againValue(state)]
    )
    if (state.status === 'watched') await spreadWatched(client, userId, titleId, state)
    return String(res.rows[0].id)
}

export async function fetchEntry(db: Queryable, id: string) {
    const { rows } = await db.query(
        `SELECT ${ENTRY_COLUMNS}, ${TITLE_COLUMNS}
         FROM watchlist_items i JOIN media_titles t ON t.id = i.title_id WHERE i.id = $1`,
        [id]
    )
    const title = mapTitle(rows[0])
    return { entry: mapEntry(rows[0], titleSlug(title)), title }
}

/** The person may edit the item's list ($1 = item, $2 = person). */
const MAY_EDIT_ITEM = `i.id = $1 AND i.deleted_at IS NULL AND EXISTS (
    SELECT 1 FROM watch_list_participants p JOIN watch_lists l ON l.id = p.list_id
    WHERE p.list_id = i.list_id AND p.user_id = $2 AND p.left_at IS NULL
      AND l.deleted_at IS NULL AND p.role IN ${EDIT_ROLES})`

/** `onlyHere` leaves the person's other lists alone (Undo puts each back). */
export async function setTitleState(
    client: Queryable, userId: number, itemId: string, state: WatchState, onlyHere: boolean
): Promise<boolean> {
    const res = await client.query(
        `UPDATE watchlist_items i
         SET status = $3, watched_on = $4, progress_season = $5, progress_episode = $6, watched_episodes = $7,
             watch_again_at = $8
         WHERE ${MAY_EDIT_ITEM} RETURNING i.title_id`,
        [itemId, userId, ...stateValues(state), againValue(state)]
    )
    if (!res.rows[0]) return false
    if (state.status === 'watched' && !onlyHere) await spreadWatched(client, userId, res.rows[0].title_id, state)
    return true
}

export async function removeTitle(client: Queryable, userId: number, itemId: string): Promise<boolean> {
    const res = await client.query(`UPDATE watchlist_items i SET deleted_at = now() WHERE ${MAY_EDIT_ITEM}`, [itemId, userId])
    return !!res.rowCount
}

export const setRating = (client: Queryable, userId: number, titleId: string, rating: WatchRating | null) =>
    client.query(
        `INSERT INTO title_ratings (user_id, title_id, rating) VALUES ($1, $2, $3)
         ON CONFLICT (user_id, title_id) DO UPDATE SET rating = EXCLUDED.rating`,
        [userId, titleId, rating]
    )

// ── Lists themselves ──

export async function createList(client: Queryable, userId: number, input: ListInput): Promise<string> {
    const res = await client.query(
        'INSERT INTO watch_lists (name, visibility, color, created_by) VALUES ($1, $2, $3, $4) RETURNING id',
        [input.name, input.visibility, input.color, userId]
    )
    const id = String(res.rows[0].id)
    await addOwner(client, id, userId)
    await setParticipants(client, id, input.participants)
    return id
}

/** Make the list's people exactly these, plus its owner, who never changes. */
async function setParticipants(client: Queryable, listId: string, people: ListInput['participants']) {
    const { rows } = await client.query(
        'SELECT user_id, role FROM watch_list_participants WHERE list_id = $1 AND left_at IS NULL',
        [listId]
    )
    const now = new Map(rows.map((r) => [String(r.user_id), r.role as ListRole]))
    const next = new Map(people.map((p) => [p.userId, p.role]))
    for (const [userId, role] of Array.from(now)) {
        if (role === 'owner' || next.has(userId)) continue
        await client.query(
            'UPDATE watch_list_participants SET left_at = now() WHERE list_id = $1 AND user_id = $2 AND left_at IS NULL',
            [listId, userId]
        )
    }
    for (const [userId, role] of Array.from(next)) {
        const current = now.get(userId)
        if (current === 'owner' || current === role) continue
        await client.query(
            `INSERT INTO watch_list_participants (list_id, user_id, role)
             SELECT $1, id, $3 FROM users WHERE id = $2 AND deleted_at IS NULL
             ON CONFLICT (list_id, user_id) WHERE left_at IS NULL DO UPDATE SET role = EXCLUDED.role`,
            [listId, userId, role]
        )
    }
}

export type ListWrite = 'ok' | 'not_found' | 'forbidden' | 'conflict'

export async function updateList(
    client: Queryable, userId: number, listId: string, input: ListInput, expectedUpdatedAt: string
): Promise<ListWrite> {
    const access = await listAccess(client, userId, listId, true)
    if (!access?.visible) return 'not_found'
    if (!canManageList(access.role)) return 'forbidden'
    if (!occTokensMatch(access.updatedAt, expectedUpdatedAt)) return 'conflict'
    // Always touched, so a change of people alone moves updated_at too
    await client.query(
        'UPDATE watch_lists SET name = CASE WHEN is_builtin THEN name ELSE $2 END, visibility = $3, color = $4 WHERE id = $1',
        [listId, input.name, input.visibility, input.color]
    )
    await setParticipants(client, listId, input.participants)
    return 'ok'
}

export async function deleteList(client: Queryable, userId: number, listId: string): Promise<ListWrite> {
    const access = await listAccess(client, userId, listId, true)
    if (!access?.visible) return 'not_found'
    if (!canDeleteList(access)) return 'forbidden'
    await client.query('UPDATE watch_lists SET deleted_at = now() WHERE id = $1', [listId])
    return 'ok'
}

/** Null = back to their own Watchlist. */
export async function pinList(client: Queryable, userId: number, listId: string | null): Promise<boolean> {
    if (listId !== null && !(await listAccess(client, userId, listId))?.visible) return false
    await client.query('UPDATE users SET pinned_watch_list_id = $2 WHERE id = $1', [userId, listId])
    return true
}
