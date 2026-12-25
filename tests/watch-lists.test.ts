/**
 * Watch lists: who may do what, what "watched" touches, and what each person
 * can see. The SQL half runs against the local docker Postgres (pnpm
 * docker:up) in one transaction that's rolled back; no app data is touched.
 */
import { Pool, type PoolClient } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { canDeleteList, groupLists, homeList, itemsByList, listName, onWatchlist, withAgain, withoutTitle, withRating, withState, withTitle } from '../lib/watch/data'
import {
    addTitle, createList, deleteList, fetchWatchData, pinList, removeTitle, setRating, setTitleState, updateList,
} from '../lib/watch/lists'
import { parseListInput, parseRating } from '../lib/watch/state'
import type { ListRole, MediaTitle, WatchData, WatchList, WatchState } from '../lib/watch/types'

const TO_WATCH: WatchState = { status: 'to_watch', watchedOn: null, progress: null }
const WATCHED: WatchState = { status: 'watched', watchedOn: '2026-12-19', progress: null }

const movie = (tmdbId: number): MediaTitle => ({
    mediaType: 'movie', tmdbId, title: `Movie ${tmdbId}`, year: 2020, genres: [], posterPath: null, imdbId: null,
    endYear: null, runtimeMinutes: null, overview: null, seasons: [], creators: [], cast: [], trailerKey: null,
    providers: [], imdbRating: null, rtScore: null,
})

const list = (id: string, role: ListRole | null, over: Partial<WatchList> = {}): WatchList => ({
    id, name: `List ${id}`, isBuiltin: false, visibility: 'all_users', color: '#f4b6a6', createdAt: `2026-01-0${id}`, updatedAt: '', role,
    participants: [{ id: role === 'owner' ? '1' : '2', firstName: role === 'owner' ? 'Me' : 'Jenny', initials: null, iconColor: null, role: 'owner' }],
    ...over,
})

const base: WatchData = {
    userId: '1', pinnedId: null, entries: [], titles: {}, ratings: [],
    lists: [list('1', 'owner', { name: 'Watchlist', isBuiltin: true }), list('2', 'editor'), list('3', 'viewer'), list('4', null, { name: 'Watchlist', isBuiltin: true })],
}
const everywhere = ['1', '2', '3', '4'].reduce((d, id) => ({ ...d, entries: [...withTitle(d, id, movie(9), TO_WATCH).entries], titles: { 'movie-9': movie(9) } }), base)
const statuses = (d: WatchData) => Object.fromEntries(d.entries.map((e) => [e.listId, e.status]))

describe('list rules (client)', () => {
    it('opens on the pinned list while it can be seen, else your Watchlist', () => {
        expect(homeList(base)?.id).toBe('1')
        expect(homeList({ ...base, pinnedId: '2' })?.id).toBe('2')
        expect(homeList({ ...base, pinnedId: '99' })?.id).toBe('1')
    })

    it('names a Watchlist after the people who run it together', () => {
        const shared = (...people: [string, WatchList['participants'][number]['role']][]) =>
            listName(list('1', 'owner', {
                name: 'Watchlist', isBuiltin: true,
                participants: people.map(([firstName, role]) => ({ id: firstName, firstName, initials: null, iconColor: null, role })),
            }))
        expect(shared(['Ivan', 'owner'], ['Jenny', 'editor'])).toBe('Watchlist (Ivan & Jenny)')
        expect(shared(['Ivan', 'owner'], ['Jenny', 'admin'], ['Sam', 'editor'])).toBe('Watchlist (Ivan, Jenny & Sam)')
        expect(shared(['Ivan', 'owner'], ['Jenny', 'editor'], ['Sam', 'editor'], ['Lee', 'editor'])).toBe('Watchlist (Ivan, Jenny & 2 more)')
        // Someone who only looks doesn't make it theirs too
        expect(shared(['Ivan', 'owner'], ['Jenny', 'viewer'])).toBe('Watchlist')
    })

    it("names someone else's Watchlist after them, and hides it while it's empty", () => {
        expect(base.lists.map(listName)).toEqual(['Watchlist', 'List 2', 'List 3', "Jenny's watchlist"])
        expect(groupLists({ ...base, pinnedId: '3' }).yours.map((l) => l.id)).toEqual(['3', '1', '2'])
        expect(groupLists(base).others).toEqual([])
        expect(groupLists(everywhere).others.map((l) => l.id)).toEqual(['4'])
    })

    it('never lets the built-in list be deleted', () => {
        expect(base.lists.map(canDeleteList)).toEqual([false, false, false, false])
        expect(canDeleteList(list('5', 'owner'))).toBe(true)
    })

    it('marks watched on every list you can edit, and moves back on one only', () => {
        const watched = withState(everywhere, '1', 'movie-9', WATCHED)
        expect(statuses(watched)).toEqual({ 1: 'watched', 2: 'watched', 3: 'to_watch', 4: 'to_watch' })
        expect(statuses(withState(watched, '1', 'movie-9', TO_WATCH))).toEqual({ 1: 'to_watch', 2: 'watched', 3: 'to_watch', 4: 'to_watch' })
        expect(statuses(withState(everywhere, '1', 'movie-9', WATCHED, true))[2]).toBe('to_watch')
        expect(statuses(withoutTitle(watched, '1', 'movie-9'))).toEqual({ 2: 'watched', 3: 'to_watch', 4: 'to_watch' })
    })

    it('puts something seen back on one watchlist, still watched as before', () => {
        const watched = withState(everywhere, '1', 'movie-9', WATCHED)
        const again = withState(watched, '1', 'movie-9', withAgain(WATCHED, true), true)
        const on = (d: WatchData, id: string) => d.entries.find((e) => e.listId === id && e.slug === 'movie-9')!
        expect(on(again, '1')).toMatchObject(WATCHED)
        expect([on(again, '1'), on(again, '2')].map(onWatchlist)).toEqual([true, false])
        // A new date from another list reaches it without taking it off
        const dated = withState(again, '2', 'movie-9', { ...WATCHED, watchedOn: '2026-12-01' })
        expect(on(dated, '1')).toMatchObject({ watchedOn: '2026-12-01', againAt: on(again, '1').againAt })
        expect(onWatchlist(on(withState(again, '1', 'movie-9', withAgain(WATCHED, false), true), '1'))).toBe(false)
    })

    it('shows your rating on every list, and keeps rows that did not change', () => {
        const rated = withRating(everywhere, { mediaType: 'movie', tmdbId: 9 }, 'up')
        const items = itemsByList(rated)
        expect(items.get('1')![0]).toMatchObject({ rating: 'up', ratings: [{ userId: '1', rating: 'up' }] })
        expect(items.get('4')![0]).toMatchObject({ rating: 'up', ratings: [] })
        expect(itemsByList({ ...rated }).get('1')![0]).toBe(items.get('1')![0])
    })

    it('reads the list form, and refuses a second owner', () => {
        const form = { name: ' Horror ', visibility: 'all_users', color: '#d3bfe8', participants: [{ userId: 2, role: 'editor' }] }
        expect(parseListInput(form)).toEqual({ name: 'Horror', visibility: 'all_users', color: '#d3bfe8', participants: [{ userId: '2', role: 'editor' }] })
        expect(parseListInput({ ...form, name: ' ' })).toBeNull()
        expect(parseListInput({ ...form, visibility: 'public' })).toBeNull()
        expect(parseListInput({ ...form, color: 'red' })).toBeNull()
        expect(parseListInput({ ...form, participants: [{ userId: '2', role: 'owner' }] })).toBeNull()
        expect([parseRating('up'), parseRating(null), parseRating('great'), parseRating(undefined)]).toEqual(['up', null, undefined, undefined])
    })
})

describe('list rules (SQL)', () => {
    const pool = new Pool({
        connectionString: process.env.TEST_DATABASE_URL ?? 'postgres://gus:yellow_shirt_dev@localhost:5432/gustavo_dev',
    })
    let db: PoolClient
    const user: Record<'owner' | 'editor' | 'viewer' | 'stranger', number> = { owner: 0, editor: 0, viewer: 0, stranger: 0 }
    let titleId: string
    const SLUG = 'movie-2147480001'
    const input = (over = {}) => ({ name: 'Test', visibility: 'participants' as const, color: '#f4b6a6', participants: [], ...over })
    const see = async (id: number, listId: string) => (await fetchWatchData(db, id)).lists.find((l) => l.id === listId)
    const entry = async (id: number, listId: string) => (await fetchWatchData(db, id)).entries.find((e) => e.listId === listId && e.slug === SLUG)

    beforeAll(async () => {
        db = await pool.connect()
        await db.query('BEGIN')
        for (const key of Object.keys(user) as (keyof typeof user)[]) {
            const r = await db.query('INSERT INTO users (name) VALUES ($1) RETURNING id', [`${key} test`])
            user[key] = r.rows[0].id
        }
        const t = await db.query("INSERT INTO media_titles (media_type, tmdb_id, title) VALUES ('movie', 2147480001, 'Test') RETURNING id")
        titleId = t.rows[0].id
    })
    afterAll(async () => {
        await db?.query('ROLLBACK')
        db?.release()
        await pool.end()
    })

    const shared = () =>
        createList(db, user.owner, input({
            participants: [
                { userId: String(user.editor), role: 'editor' as const },
                { userId: String(user.viewer), role: 'viewer' as const },
            ],
        }))

    it('hides a participants-only list from everyone else', async () => {
        const id = await shared()
        expect((await see(user.owner, id))?.participants.map((p) => p.role)).toEqual(['owner', 'editor', 'viewer'])
        expect((await see(user.viewer, id))?.role).toBe('viewer')
        expect(await see(user.stranger, id)).toBeUndefined()
        expect(await pinList(db, user.stranger, id)).toBe(false)
        const open = await createList(db, user.owner, input({ visibility: 'all_users' }))
        expect((await see(user.stranger, open))?.role).toBeNull()
    })

    it('lets only editors and up change titles', async () => {
        const id = await shared()
        expect(await addTitle(db, user.viewer, id, titleId, TO_WATCH)).toBeNull()
        expect(await addTitle(db, user.stranger, id, titleId, TO_WATCH)).toBeNull()
        const item = (await addTitle(db, user.editor, id, titleId, TO_WATCH))!
        for (const who of [user.viewer, user.stranger]) {
            expect(await setTitleState(db, who, item, WATCHED, false)).toBe(false)
            expect(await removeTitle(db, who, item)).toBe(false)
        }
        expect(await removeTitle(db, user.owner, item)).toBe(true)
        expect(await entry(user.owner, id)).toBeUndefined()
    })

    it('puts watched on the other lists that person can edit, and undo on one', async () => {
        const [a, b, viewOnly] = [
            await shared(),
            await createList(db, user.editor, input()),
            await createList(db, user.owner, input({ participants: [{ userId: String(user.editor), role: 'viewer' as const }] })),
        ]
        const item = (await addTitle(db, user.owner, a, titleId, TO_WATCH))!
        await addTitle(db, user.editor, b, titleId, TO_WATCH)
        await addTitle(db, user.owner, viewOnly, titleId, TO_WATCH)
        await setTitleState(db, user.editor, item, WATCHED, false)
        expect(await entry(user.editor, a)).toMatchObject(WATCHED)
        expect(await entry(user.editor, b)).toMatchObject(WATCHED)
        expect(await entry(user.editor, viewOnly)).toMatchObject(TO_WATCH)
        await setTitleState(db, user.editor, item, TO_WATCH, false)
        expect(await entry(user.editor, b)).toMatchObject(WATCHED)
    })

    it('saves something seen as wanted again, on that list only', async () => {
        const [a, b] = [await shared(), await createList(db, user.owner, input())]
        const item = (await addTitle(db, user.owner, a, titleId, WATCHED))!
        const other = (await addTitle(db, user.owner, b, titleId, WATCHED))!
        const again = withAgain(WATCHED, true)
        await setTitleState(db, user.owner, item, again, true)
        expect(await entry(user.owner, a)).toMatchObject(again)
        expect((await entry(user.owner, b))?.againAt).toBeNull()
        await setTitleState(db, user.owner, other, { ...WATCHED, watchedOn: '2026-12-01' }, false)
        expect(await entry(user.owner, a)).toMatchObject({ ...again, watchedOn: '2026-12-01' })
        await setTitleState(db, user.owner, item, TO_WATCH, true)
        expect((await entry(user.owner, a))?.againAt).toBeNull()
    })

    it('keeps exactly which episodes were watched, on every list', async () => {
        const [a, b] = [await shared(), await createList(db, user.owner, input())]
        const item = (await addTitle(db, user.owner, a, titleId, TO_WATCH))!
        const progress = { season: 3, episode: 1, watched: { 1: [1, 2], 3: [1] } }
        await setTitleState(db, user.owner, item, { status: 'watching', watchedOn: null, progress }, false)
        expect((await entry(user.owner, a))?.progress).toEqual(progress)
        await addTitle(db, user.owner, b, titleId, { ...WATCHED, progress })
        expect(await entry(user.owner, a)).toMatchObject({ ...WATCHED, progress })
        await setTitleState(db, user.owner, item, TO_WATCH, false)
        expect((await entry(user.owner, a))?.progress).toBeNull()
    })

    it('keeps part of a show to its own list, and spreads all of it', async () => {
        const seasons = [{ number: 1, year: null, episodes: 2 }, { number: 2, year: null, episodes: 1 }]
        const t = await db.query(
            "INSERT INTO media_titles (media_type, tmdb_id, title, seasons) VALUES ('tv', 2147480002, 'Show', $1) RETURNING id",
            [JSON.stringify(seasons)]
        )
        const tv = t.rows[0].id
        const [a, b] = [await shared(), await createList(db, user.owner, input())]
        const item = (await addTitle(db, user.owner, a, tv, TO_WATCH))!
        await addTitle(db, user.owner, b, tv, TO_WATCH)
        const onB = async () => (await fetchWatchData(db, user.owner)).entries.find((e) => e.listId === b && e.slug === 'tv-2147480002')?.status
        await setTitleState(db, user.owner, item, { ...WATCHED, progress: { season: 1, episode: 2, watched: { 1: [1, 2] } } }, false)
        expect(await onB()).toBe('to_watch')
        await setTitleState(db, user.owner, item, { ...WATCHED, progress: { season: 2, episode: 1, watched: { 1: [1, 2], 2: [1] } } }, false)
        expect(await onB()).toBe('watched')
    })

    it("shows a rating only through a list you can see", async () => {
        const hidden = await createList(db, user.owner, input())
        await addTitle(db, user.owner, hidden, titleId, TO_WATCH)
        // Clear of the other tests' shared lists
        await db.query('UPDATE watch_lists SET deleted_at = now() WHERE created_by = $1 AND id <> $2', [user.owner, hidden])
        await setRating(db, user.owner, titleId, 'two_up')
        const ratings = async (id: number) => (await fetchWatchData(db, id)).ratings.filter((r) => r.slug === SLUG)
        expect(await ratings(user.owner)).toHaveLength(1)
        expect(await ratings(user.viewer)).toEqual([])
        const { updatedAt } = (await see(user.owner, hidden))!
        await updateList(db, user.owner, hidden, input({ visibility: 'all_users' }), updatedAt)
        expect(await ratings(user.viewer)).toEqual([{ userId: String(user.owner), slug: SLUG, rating: 'two_up' }])
        await setRating(db, user.owner, titleId, null)
        expect(await ratings(user.owner)).toEqual([])
    })

    it('edits people in one go, keeps the owner, and refuses the rest', async () => {
        const id = await shared()
        const { updatedAt } = (await see(user.owner, id))!
        const next = input({
            name: 'Renamed',
            color: '#a9d8f2',
            participants: [
                { userId: String(user.owner), role: 'viewer' as const },
                { userId: String(user.editor), role: 'admin' as const },
                { userId: String(user.stranger), role: 'viewer' as const },
            ],
        })
        expect(await updateList(db, user.editor, id, next, updatedAt)).toBe('forbidden')
        expect(await updateList(db, user.stranger, id, next, updatedAt)).toBe('not_found')
        expect(await updateList(db, user.owner, id, next, '2020-01-01T00:00:00Z')).toBe('conflict')
        expect(await updateList(db, user.owner, id, next, updatedAt)).toBe('ok')
        const after = (await see(user.owner, id))!
        expect(after).toMatchObject({ name: 'Renamed', color: '#a9d8f2' })
        expect(Object.fromEntries(after.participants.map((p) => [p.id, p.role]))).toEqual({
            [user.owner]: 'owner', [user.editor]: 'admin', [user.stranger]: 'viewer',
        })
        expect(await deleteList(db, user.editor, id)).toBe('forbidden')
        expect(await deleteList(db, user.owner, id)).toBe('ok')
        expect(await see(user.owner, id)).toBeUndefined()
    })

    it('keeps the built-in name and never deletes it', async () => {
        const { rows } = await db.query("INSERT INTO watch_lists (name, is_builtin, created_by) VALUES ('Watchlist', true, $1) RETURNING id", [user.owner])
        const id = String(rows[0].id)
        await db.query("INSERT INTO watch_list_participants (list_id, user_id, role) VALUES ($1, $2, 'owner')", [id, user.owner])
        const { updatedAt } = (await see(user.owner, id))!
        expect(await updateList(db, user.owner, id, input({ name: 'Mine' }), updatedAt)).toBe('ok')
        expect((await see(user.owner, id))?.name).toBe('Watchlist')
        expect(await deleteList(db, user.owner, id)).toBe('forbidden')
    })
})
