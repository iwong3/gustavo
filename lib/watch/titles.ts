// The shared title cache (media_titles). Server-only.
//
// Title data comes from TMDB, scores from OMDb, its pages on streaming services
// from Wikidata. Opening a title always fetches them all again (getTitle). Lists show what's saved, except for what they can't
// wait for (refreshForLists): scores OMDb never answered for, and new episodes
// and episode names of shows you're watching. OMDb allows 1,000 lookups a day, so never a whole
// list. What's on a list lives in watchlist_items, untouched.

import pool from '@/lib/db'

import { fetchScores, type Scores } from './omdb'
import { keepNames, seasonToName } from './progress'
import { oneOfEach } from './services'
import { titleSlug, type TitleRef } from './state'
import { fetchEpisodeNames, fetchTmdbDetails, tmdbConfigured } from './tmdb'
import type { MediaTitle, Progress, Season, ServicePaths } from './types'
import { fetchServicePaths } from './wikidata'

// TMDB allows keeping its data about 6 months; titles nobody opens get there
const MAX_AGE_DAYS = 150
const OLD_BATCH = 5
/** Most scores to ask for in one visit; the rest come with the next one. */
const SCORES_BATCH = 40

/** Columns for mapTitle; the table is aliased `t`. */
export const TITLE_COLUMNS = `
    t.media_type, t.tmdb_id, t.imdb_id, t.title, t.release_year, t.end_year,
    t.runtime_minutes, t.genres, t.overview, t.poster_path, t.seasons,
    t.creators, t.top_cast, t.trailer_key, t.providers, t.service_ids, t.imdb_rating, t.rt_score`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapTitle(r: any): MediaTitle {
    return {
        mediaType: r.media_type,
        tmdbId: r.tmdb_id,
        imdbId: r.imdb_id,
        title: r.title,
        year: r.release_year,
        endYear: r.end_year,
        runtimeMinutes: r.runtime_minutes,
        genres: r.genres,
        overview: r.overview,
        posterPath: r.poster_path,
        seasons: r.seasons,
        creators: r.creators,
        cast: r.top_cast,
        trailerKey: r.trailer_key,
        // Older rows were saved with every version of a service
        providers: oneOfEach(r.providers),
        servicePaths: r.service_ids,
        imdbRating: r.imdb_rating === null ? null : parseFloat(r.imdb_rating),
        rtScore: r.rt_score,
    }
}

type Fetched = { details: Awaited<ReturnType<typeof fetchTmdbDetails>>; scores: Scores | null; servicePaths: ServicePaths | null }

async function fetchTitle(ref: TitleRef): Promise<Fetched> {
    const details = await fetchTmdbDetails(ref.mediaType, ref.tmdbId)
    const [scores, servicePaths] = await Promise.all([
        details.imdbId ? fetchScores(details.imdbId) : null,
        fetchServicePaths(ref.mediaType, ref.tmdbId, details.imdbId),
    ])
    return { details, scores, servicePaths }
}

/** Insert or refresh the cached row; scores and service pages that didn't come
 *  are kept, and so are episode names, which only the lists ask for. */
async function storeTitle({ details: d, scores, servicePaths }: Fetched): Promise<string> {
    const old = await cachedTitle(d)
    const seasons = keepNames(d.seasons, old?.seasons ?? [])
    const res = await pool.query(
        `INSERT INTO media_titles (
            media_type, tmdb_id, imdb_id, title, release_year, end_year, runtime_minutes,
            genres, overview, poster_path, seasons, creators, top_cast, trailer_key, providers,
            imdb_rating, rt_score, scores_fetched_at, service_ids
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17,
                 CASE WHEN $18::boolean THEN now() END, $19)
         ON CONFLICT (media_type, tmdb_id) DO UPDATE SET
            imdb_id = EXCLUDED.imdb_id,
            title = EXCLUDED.title,
            release_year = EXCLUDED.release_year,
            end_year = EXCLUDED.end_year,
            runtime_minutes = EXCLUDED.runtime_minutes,
            genres = EXCLUDED.genres,
            overview = EXCLUDED.overview,
            poster_path = EXCLUDED.poster_path,
            seasons = EXCLUDED.seasons,
            creators = EXCLUDED.creators,
            top_cast = EXCLUDED.top_cast,
            trailer_key = EXCLUDED.trailer_key,
            providers = EXCLUDED.providers,
            imdb_rating = CASE WHEN $18::boolean THEN EXCLUDED.imdb_rating ELSE media_titles.imdb_rating END,
            rt_score = CASE WHEN $18::boolean THEN EXCLUDED.rt_score ELSE media_titles.rt_score END,
            scores_fetched_at = COALESCE(EXCLUDED.scores_fetched_at, media_titles.scores_fetched_at),
            service_ids = COALESCE(EXCLUDED.service_ids, media_titles.service_ids),
            fetched_at = now()
         RETURNING id`,
        [
            d.mediaType, d.tmdbId, d.imdbId, d.title, d.year, d.endYear, d.runtimeMinutes,
            d.genres, d.overview, d.posterPath, JSON.stringify(seasons), d.creators, d.cast,
            d.trailerKey, d.providers, scores?.imdbRating ?? null, scores?.rtScore ?? null,
            scores !== null, servicePaths && JSON.stringify(servicePaths),
        ]
    )
    return res.rows[0].id
}

async function cachedTitle(ref: TitleRef) {
    const res = await pool.query(
        `SELECT t.id, ${TITLE_COLUMNS}
         FROM media_titles t WHERE t.media_type = $1 AND t.tmdb_id = $2`,
        [ref.mediaType, ref.tmdbId]
    )
    return res.rows[0] ?? null
}

/** A title for its page, always fetched again. Unsaved ones aren't stored. */
export async function getTitle(ref: TitleRef): Promise<MediaTitle> {
    const cached = await cachedTitle(ref)
    try {
        const fetched = await fetchTitle(ref)
        if (cached) {
            await storeTitle(fetched)
            return mapTitle(await cachedTitle(ref))
        }
        return {
            ...fetched.details,
            servicePaths: fetched.servicePaths,
            imdbRating: fetched.scores?.imdbRating ?? null,
            rtScore: fetched.scores?.rtScore ?? null,
        }
    } catch (err) {
        // Old data beats none
        if (!cached) throw err
        console.error('Title refresh failed:', err)
        return mapTitle(cached)
    }
}

/** The cached row's id, fetching the title first if we don't have it. */
export async function ensureTitle(ref: TitleRef): Promise<string> {
    const cached = await cachedTitle(ref)
    return cached ? cached.id : storeTitle(await fetchTitle(ref))
}

/** True = something was stored. */
async function fillScores(id: string, imdbId: string): Promise<boolean> {
    const scores = await fetchScores(imdbId)
    if (!scores) return false
    await pool.query(
        'UPDATE media_titles SET imdb_rating = $2, rt_score = $3, scores_fetched_at = now() WHERE id = $1',
        [id, scores.imdbRating, scores.rtScore]
    )
    return true
}

type WatchingRow = {
    id: string
    tmdb_id: number
    end_year: number | null
    seasons: Season[]
    /** Where each of this person's lists is in it. */
    places: Progress[]
}

/** A show being watched: new episodes while it's running, and the names of the
 *  season's episodes. Null = nothing new. */
async function refreshWatching(r: WatchingRow): Promise<string | null> {
    const details = r.end_year === null ? await fetchTmdbDetails('tv', r.tmdb_id) : null
    const endYear = details ? details.endYear : r.end_year
    let seasons = details ? keepNames(details.seasons, r.seasons) : r.seasons
    const wanted = new Set(r.places.map((progress) => seasonToName({ title: { seasons, endYear }, progress })))
    let named = false
    for (const number of Array.from(wanted)) {
        if (number === null) continue
        try {
            const names = await fetchEpisodeNames(r.tmdb_id, number)
            seasons = seasons.map((s) => (s.number === number ? { ...s, names } : s))
            named = true
        } catch (err) {
            // The rows do without; asked again next time
            console.error('Episode names failed:', err)
        }
    }
    if (details) return storeTitle({ details: { ...details, seasons }, scores: null, servicePaths: null })
    if (!named) return null
    await pool.query('UPDATE media_titles SET seasons = $2 WHERE id = $1', [r.id, JSON.stringify(seasons)])
    return r.id
}

/** What the lists can't wait for: scores OMDb never answered for, on any list
 *  this person sees, and the episodes and their names of shows being watched on
 *  theirs (TMDB only). Returns the titles that got something, by slug. */
export async function refreshForLists(userId: number): Promise<Record<string, MediaTitle>> {
    const { rows } = await pool.query(
        `SELECT t.id, t.tmdb_id, t.imdb_id, t.end_year, t.seasons,
                t.scores_fetched_at IS NULL AND t.imdb_id IS NOT NULL AS no_scores,
                json_agg(json_build_object(
                    'season', i.progress_season, 'episode', i.progress_episode, 'watched', i.watched_episodes
                )) FILTER (
                    WHERE t.media_type = 'tv' AND i.status = 'watching' AND p.id IS NOT NULL
                      AND i.progress_season IS NOT NULL AND i.progress_episode IS NOT NULL AND i.watched_episodes IS NOT NULL
                ) AS places
         FROM watchlist_items i
         JOIN watch_lists l ON l.id = i.list_id AND l.deleted_at IS NULL
         LEFT JOIN watch_list_participants p ON p.list_id = l.id AND p.user_id = $1 AND p.left_at IS NULL
         JOIN media_titles t ON t.id = i.title_id
         WHERE i.deleted_at IS NULL AND (p.id IS NOT NULL OR l.visibility = 'all_users')
         GROUP BY t.id
         ORDER BY random()`,
        [userId]
    )
    const jobs = [
        ...rows.filter((r) => r.no_scores).slice(0, SCORES_BATCH).map(async (r) => ((await fillScores(r.id, r.imdb_id)) ? r.id : null)),
        ...rows.filter((r) => r.places).map(refreshWatching),
    ]
    const ids: string[] = []
    for (const r of await Promise.allSettled(jobs)) {
        if (r.status === 'rejected') console.error('Title refresh failed:', r.reason)
        else if (r.value) ids.push(r.value)
    }
    if (!ids.length) return {}
    const fresh = await pool.query(`SELECT ${TITLE_COLUMNS} FROM media_titles t WHERE t.id = ANY($1)`, [ids])
    return Object.fromEntries(fresh.rows.map(mapTitle).map((t) => [titleSlug(t), t]))
}

/** Refresh a few titles nobody has opened for months. Random picks, so one that
 *  always fails (gone from TMDB) can't hold up the rest. Never throws. */
export async function refreshOldTitles(): Promise<void> {
    if (!tmdbConfigured()) return
    try {
        const { rows } = await pool.query(
            `SELECT media_type, tmdb_id FROM media_titles
             WHERE fetched_at < now() - interval '${MAX_AGE_DAYS} days' ORDER BY random() LIMIT ${OLD_BATCH}`
        )
        const done = await Promise.allSettled(
            rows.map(async (r) => storeTitle(await fetchTitle({ mediaType: r.media_type, tmdbId: r.tmdb_id })))
        )
        for (const r of done) if (r.status === 'rejected') console.error('Title refresh failed:', r.reason)
    } catch (err) {
        console.error('Title refresh failed:', err)
    }
}
