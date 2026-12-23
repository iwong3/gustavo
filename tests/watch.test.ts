import { describe, expect, it, vi } from 'vitest'

import { filterToWatch, groupByMonth, isToWatch, isWatching, lengthText, runtimeText, searchItems, yearsText } from '../lib/watch/list'
import { fetchScores, mapScores } from '../lib/watch/omdb'
import {
    everyEpisode, fillSkipped, nextEpisode, skippedBefore, tapEpisode, tapSeason, watchedCount, withProgress, withStatus,
} from '../lib/watch/progress'
import { parseTitleSlug, parseWatchState } from '../lib/watch/state'
import { fetchProviderLogos, mapDetails, mapSearch } from '../lib/watch/tmdb'
import type { MediaTitle, WatchItem } from '../lib/watch/types'

const seasons = [
    { number: 1, year: 2022, episodes: 3 },
    { number: 2, year: 2025, episodes: 2 },
]
const title = (over: Partial<MediaTitle> = {}): MediaTitle => ({
    mediaType: 'tv', tmdbId: 1, title: 'Show', year: 2022, genres: ['Drama'], posterPath: null,
    imdbId: null, endYear: 2025, runtimeMinutes: null, overview: null, seasons, creators: [],
    cast: [], trailerKey: null, providers: [], imdbRating: 8, rtScore: null, ...over,
})
const item = (over: Partial<WatchItem> = {}): WatchItem => ({
    id: '1', listId: '1', slug: 'tv-1', status: 'watching', rating: null, ratings: [], watchedOn: null, progress: null,
    createdAt: '2026-12-01T00:00:00Z', title: title(), ...over,
})
const TODAY = '2026-12-22'

/** Progress at the last of these: at({ 1: [1, 2] }) or at({ 1: [1], 3: [1] }, 1, 1). */
const at = (watched: Record<number, number[]>, season?: number, episode?: number) => {
    const s = season ?? Math.max(...Object.keys(watched).map(Number))
    return { season: s, episode: episode ?? watched[s][watched[s].length - 1], watched }
}
const ALL = at({ 1: [1, 2, 3], 2: [1, 2] })

describe('episode progress', () => {
    it('starts at the first episode and rolls into the next season', () => {
        expect(nextEpisode(seasons, null)).toEqual({ season: 1, episode: 1 })
        expect(nextEpisode(seasons, at({ 1: [1, 2, 3] }))).toEqual({ season: 2, episode: 1 })
        expect(nextEpisode(seasons, ALL)).toBeNull()
        expect(everyEpisode(seasons)).toEqual(ALL)
    })

    it('marks one episode without the ones before it', () => {
        const p = tapEpisode(null, 2, 1)
        expect(p).toEqual(at({ 2: [1] }))
        expect(watchedCount(seasons, p)).toBe(1)
        expect(nextEpisode(seasons, p)).toEqual({ season: 2, episode: 2 })
        // Skipped ones don't come up by themselves
        expect(nextEpisode(seasons, at({ 2: [1, 2] }))).toBeNull()
    })

    it('follows you back to an earlier season, past what you have seen', () => {
        const p = tapEpisode(at({ 1: [2], 2: [1] }), 1, 1)
        expect(p).toEqual(at({ 1: [1, 2], 2: [1] }, 1, 1))
        expect(nextEpisode(seasons, p)).toEqual({ season: 1, episode: 3 })
    })

    it('picks up new episodes added to a caught-up show', () => {
        const more = [seasons[0], { ...seasons[1], episodes: 4 }]
        expect(nextEpisode(more, ALL)).toEqual({ season: 2, episode: 3 })
    })

    it('tapping a watched episode takes only it back', () => {
        expect(tapEpisode(at({ 1: [1, 2, 3] }), 1, 3)).toEqual(at({ 1: [1, 2] }))
        expect(tapEpisode(at({ 1: [1, 2, 3], 2: [1] }), 2, 1)).toEqual(at({ 1: [1, 2, 3] }))
        expect(tapEpisode(at({ 1: [1, 2, 3], 2: [1] }), 1, 2)).toEqual(at({ 1: [1, 3], 2: [1] }))
        expect(tapEpisode(at({ 1: [1], 2: [1] }, 1, 1), 1, 1)).toEqual(at({ 2: [1] }))
        expect(tapEpisode(at({ 1: [1] }), 1, 1)).toBeNull()
    })

    it('a season goes all on, then all off; an earlier one leaves you where you are', () => {
        const p = tapSeason(at({ 2: [1] }), seasons[0])
        expect(p).toEqual(at({ 1: [1, 2, 3], 2: [1] }))
        expect(tapSeason(p, seasons[0])).toEqual(at({ 2: [1] }))
        expect(tapSeason(p, seasons[1])).toEqual(ALL)
        expect(tapSeason(ALL, seasons[1])).toEqual(at({ 1: [1, 2, 3] }))
        expect(tapSeason(null, seasons[1])).toEqual(at({ 2: [1, 2] }))
    })

    it('offers the skipped run right before where you are', () => {
        expect(skippedBefore(at({ 1: [1, 5] }))).toEqual({ season: 1, from: 2, to: 4 })
        expect(fillSkipped(at({ 1: [1, 5] }))).toEqual(at({ 1: [1, 2, 3, 4, 5] }))
        expect(skippedBefore(at({ 1: [3, 4] }))).toBeNull()
        expect(skippedBefore(at({ 2: [1] }))).toBeNull()
    })
})

describe('status changes', () => {
    it('seeing all of an ended show marks it watched today', () => {
        expect(withProgress(item(), ALL, TODAY)).toMatchObject({ status: 'watched', watchedOn: TODAY })
    })

    it('with a season skipped, the last episode leaves it for you to finish, and it stays skipped', () => {
        const latest = at({ 2: [1, 2] })
        expect(withProgress(item(), latest, TODAY).status).toBe('watching')
        const done = item(withStatus(item({ progress: latest }), 'watched', TODAY))
        expect(done).toMatchObject({ status: 'watched', progress: latest })
        // Marking the skipped season later keeps it watched, and its date
        expect(withProgress(done, tapSeason(latest, seasons[0]), '2026-12-30')).toEqual({ status: 'watched', watchedOn: TODAY, progress: ALL })
    })

    it('catching up on a running show keeps it in Watching', () => {
        const running = item({ title: title({ endYear: null }) })
        expect(withProgress(running, ALL, TODAY).status).toBe('watching')
    })

    it('un-marking the last episode of a watched show moves it back to Watching', () => {
        const watched = item({ status: 'watched', watchedOn: '2026-01-01', progress: ALL })
        expect(withProgress(watched, tapEpisode(ALL, 2, 2), TODAY)).toMatchObject({
            status: 'watching', watchedOn: null,
        })
    })

    it('marking watched fills in every episode; going back clears them', () => {
        const done = withStatus(item({ progress: at({ 1: [1] }) }), 'watched', TODAY)
        expect(done).toMatchObject({ status: 'watched', watchedOn: TODAY, progress: ALL })
        expect(withStatus(item(done), 'to_watch', TODAY)).toMatchObject({ progress: null, watchedOn: null })
    })

    it('watched with no date stays undated, and groups last', () => {
        const undated = item(withStatus(item(), 'watched', null))
        expect(undated).toMatchObject({ status: 'watched', watchedOn: null, progress: ALL })
        expect(withProgress(undated, ALL, TODAY).watchedOn).toBeNull()
        const dated = item({ id: '2', status: 'watched', watchedOn: '2020-01-01' })
        expect(groupByMonth([undated, dated]).map((g) => g.key)).toEqual(['2020-01', ''])
    })

    it('re-tapping the current status changes nothing', () => {
        const watched = item({ status: 'watched', watchedOn: '2026-01-01' })
        expect(withStatus(watched, 'watched', TODAY).watchedOn).toBe('2026-01-01')
    })
})

describe('lists', () => {
    it('a minimum rating hides unscored titles; Any keeps them', () => {
        const items = [item(), item({ id: '2', title: title({ imdbRating: null }) })]
        expect(filterToWatch(items, { kind: null, minImdb: 7, genre: null })).toHaveLength(1)
        expect(filterToWatch(items, { kind: null, minImdb: 0, genre: null })).toHaveLength(2)
    })

    it('groups watched titles by month, newest first', () => {
        const items = ['2026-11-08', '2026-12-19', '2026-12-03'].map((watchedOn, i) =>
            item({ id: String(i), watchedOn })
        )
        expect(groupByMonth(items).map((g) => [g.key, g.items.map((x) => x.watchedOn)])).toEqual([
            ['2026-12', ['2026-12-19', '2026-12-03']],
            ['2026-11', ['2026-11-08']],
        ])
    })

    it('finds saved titles by any words, accents aside, names starting with it first', () => {
        const items = ['Children of Dune', 'Dune: Part Two', 'Amélie'].map((name) => item({ title: title({ title: name }) }))
        const names = (text: string) => searchItems(items, text).map((i) => i.title.title)
        expect(names('dune')).toEqual(['Dune: Part Two', 'Children of Dune'])
        expect(names('two dune')).toEqual(['Dune: Part Two'])
        expect(names('amelie')).toEqual(['Amélie'])
        expect(names('  ')).toEqual([])
    })

    it('only shows can be in progress', () => {
        const movie = item({ status: 'watching', title: title({ mediaType: 'movie' }) })
        expect([isWatching(movie), isToWatch(movie)]).toEqual([false, true])
        expect([isWatching(item()), isToWatch(item())]).toEqual([true, false])
        expect(isToWatch(item({ status: 'watched' }))).toBe(false)
    })

    it('writes lengths', () => {
        expect(runtimeText(106)).toBe('1h 46m')
        expect(runtimeText(120)).toBe('2h')
        expect(lengthText(title())).toBe('2 seasons, 5 episodes')
    })

    it("writes a show's run, open while it's still going", () => {
        const years = (year: number | null, endYear: number | null) => yearsText(title({ year, endYear }))
        expect([years(2012, 2016), years(2012, null), years(2019, 2019), years(null, null)]).toEqual(['2012–2016', '2012–', '2019', null])
        expect(yearsText(title({ mediaType: 'movie', year: 2019 }))).toBe('2019')
    })
})

describe('TMDB and OMDb mapping', () => {
    it('drops people from search and handles missing fields', () => {
        expect(
            mapSearch([
                { id: 1, media_type: 'person', name: 'Someone' },
                { id: 2, media_type: 'tv', name: 'Dark', first_air_date: '2017-12-01', genre_ids: [18, 10765] },
                { id: 3, media_type: 'movie', title: 'Untitled', release_date: '' },
            ])
        ).toEqual([
            { mediaType: 'tv', tmdbId: 2, title: 'Dark', year: 2017, genres: ['Drama', 'Sci-fi'], posterPath: null },
            { mediaType: 'movie', tmdbId: 3, title: 'Untitled', year: null, genres: [], posterPath: null },
        ])
    })

    it('maps a show, without specials or empty seasons', () => {
        const d = mapDetails('tv', {
            id: 5, name: 'Andor', first_air_date: '2022-09-21', last_air_date: '2025-05-13', status: 'Ended',
            genres: [{ id: 10765, name: 'Sci-Fi & Fantasy' }],
            seasons: [
                { season_number: 0, episode_count: 4 },
                { season_number: 1, air_date: '2022-09-21', episode_count: 12 },
                { season_number: 3, air_date: null, episode_count: 0 },
            ],
            created_by: [{ name: 'Tony Gilroy' }],
            external_ids: { imdb_id: 'tt9253284' },
            videos: { results: [{ site: 'YouTube', type: 'Clip', key: 'no' }, { site: 'YouTube', type: 'Trailer', key: 'yes' }] },
            'watch/providers': { results: { US: { flatrate: [{ provider_name: 'Disney Plus' }] } } },
        })
        expect(d).toMatchObject({
            endYear: 2025, imdbId: 'tt9253284', trailerKey: 'yes', genres: ['Sci-fi'],
            seasons: [{ number: 1, year: 2022, episodes: 12 }], creators: ['Tony Gilroy'], providers: ['Disney Plus'],
        })
    })

    it('reads scores, treating N/A and missing as none', () => {
        expect(mapScores({ imdbRating: '8.5', Ratings: [{ Source: 'Rotten Tomatoes', Value: '99%' }] })).toEqual({
            imdbRating: 8.5, rtScore: 99,
        })
        expect(mapScores({ imdbRating: 'N/A', Ratings: [] })).toEqual({ imdbRating: null, rtScore: null })
    })

    it("collects services' logos from movies and shows, skipping any without one", async () => {
        vi.stubGlobal('fetch', async (url: string) =>
            Response.json({ results: url.includes('/movie')
                ? [{ provider_name: 'Netflix', logo_path: '/n.jpg' }, { provider_name: 'Nothing', logo_path: null }]
                : [{ provider_name: 'Netflix', logo_path: '/n.jpg' }, { provider_name: 'Hulu', logo_path: '/h.jpg' }] })
        )
        expect(await fetchProviderLogos()).toEqual({ Netflix: '/n.jpg', Hulu: '/h.jpg' })
        vi.unstubAllGlobals()
    })

    it('tells "no such title" (an answer) from a refusal (ask again)', async () => {
        vi.stubEnv('OMDB_API_KEY', 'test')
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const reply = (status: number, Error: string) =>
            vi.stubGlobal('fetch', async () => Response.json({ Response: 'False', Error }, { status }))
        reply(200, 'Error getting data.')
        expect(await fetchScores('tt1')).toBeNull()
        reply(401, 'Invalid API key!')
        expect(await fetchScores('tt1')).toBeNull()
        reply(200, 'Movie not found!')
        expect(await fetchScores('tt1')).toEqual({ imdbRating: null, rtScore: null })
        vi.unstubAllGlobals()
        vi.unstubAllEnvs()
        vi.restoreAllMocks()
    })
})

describe('request parsing', () => {
    it('accepts valid states and rejects bad ones', () => {
        expect(parseWatchState({ status: 'to_watch' })).toEqual({
            status: 'to_watch', watchedOn: null, progress: null,
        })
        expect(parseWatchState({ status: 'later' })).toBeNull()
        expect(parseWatchState({ status: 'watched', watchedOn: '2026-02-31' })).toBeNull()
        const progress = (over: object) => parseWatchState({ status: 'watching', progress: { season: 1, episode: 2, watched: { 1: [2, 1, 2] }, ...over } })
        expect(progress({})?.progress).toEqual({ season: 1, episode: 2, watched: { 1: [1, 2] } })
        for (const bad of [{ episode: 0 }, { episode: 3 }, { watched: undefined }, { watched: { x: [1] } }, { watched: { 1: [1, 2], 2: [] } }]) {
            expect(progress(bad)).toBeNull()
        }
        expect(parseWatchState(null)).toBeNull()
    })

    it('parses title page ids', () => {
        expect(parseTitleSlug('tv-83867')).toEqual({ mediaType: 'tv', tmdbId: 83867 })
        expect(parseTitleSlug('book-1')).toBeNull()
        expect(parseTitleSlug('tv-99999999999')).toBeNull()
    })
})
