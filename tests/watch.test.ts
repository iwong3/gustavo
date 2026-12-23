import { describe, expect, it } from 'vitest'

import { filterToWatch, groupByMonth, isToWatch, isWatching, lengthText, runtimeText, searchItems } from '../lib/watch/list'
import { mapScores } from '../lib/watch/omdb'
import { nextEpisode, tapEpisode, watchedCount, withProgress, withStatus } from '../lib/watch/progress'
import { parseTitleSlug, parseWatchState } from '../lib/watch/state'
import { mapDetails, mapSearch } from '../lib/watch/tmdb'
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

describe('episode progress', () => {
    it('starts at the first episode and rolls into the next season', () => {
        expect(nextEpisode(seasons, null)).toEqual({ season: 1, episode: 1 })
        expect(nextEpisode(seasons, { season: 1, episode: 3 })).toEqual({ season: 2, episode: 1 })
        expect(nextEpisode(seasons, { season: 2, episode: 2 })).toBeNull()
    })

    it('counts everything before the position', () => {
        expect(watchedCount(seasons, null)).toBe(0)
        expect(watchedCount(seasons, { season: 2, episode: 1 })).toBe(4)
    })

    it('picks up new episodes added to a caught-up show', () => {
        const more = [seasons[0], { ...seasons[1], episodes: 4 }]
        expect(nextEpisode(more, { season: 2, episode: 2 })).toEqual({ season: 2, episode: 3 })
    })

    it('tapping the latest watched episode takes it back, across seasons too', () => {
        expect(tapEpisode(seasons, { season: 1, episode: 1 }, 1, 3)).toEqual({ season: 1, episode: 3 })
        expect(tapEpisode(seasons, { season: 1, episode: 3 }, 1, 3)).toEqual({ season: 1, episode: 2 })
        expect(tapEpisode(seasons, { season: 2, episode: 1 }, 2, 1)).toEqual({ season: 1, episode: 3 })
        expect(tapEpisode(seasons, { season: 1, episode: 1 }, 1, 1)).toBeNull()
    })
})

describe('status changes', () => {
    it('finishing an ended show marks it watched today', () => {
        expect(withProgress(item(), { season: 2, episode: 2 }, TODAY)).toMatchObject({
            status: 'watched', watchedOn: TODAY,
        })
    })

    it('catching up on a running show keeps it in Watching', () => {
        const running = item({ title: title({ endYear: null }) })
        expect(withProgress(running, { season: 2, episode: 2 }, TODAY).status).toBe('watching')
    })

    it('un-marking an episode of a watched show moves it back to Watching', () => {
        const watched = item({ status: 'watched', watchedOn: '2026-01-01', progress: { season: 2, episode: 2 } })
        expect(withProgress(watched, { season: 2, episode: 1 }, TODAY)).toMatchObject({
            status: 'watching', watchedOn: null,
        })
    })

    it('marking watched fills in every episode; going back clears them', () => {
        const done = withStatus(item({ progress: { season: 1, episode: 1 } }), 'watched', TODAY)
        expect(done).toMatchObject({ status: 'watched', watchedOn: TODAY, progress: { season: 2, episode: 2 } })
        expect(withStatus(item(done), 'to_watch', TODAY)).toMatchObject({ progress: null, watchedOn: null })
    })

    it('watched with no date stays undated, and groups last', () => {
        const undated = item(withStatus(item(), 'watched', null))
        expect(undated).toMatchObject({ status: 'watched', watchedOn: null, progress: { season: 2, episode: 2 } })
        expect(withProgress(undated, { season: 2, episode: 2 }, TODAY).watchedOn).toBeNull()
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
})

describe('request parsing', () => {
    it('accepts valid states and rejects bad ones', () => {
        expect(parseWatchState({ status: 'to_watch' })).toEqual({
            status: 'to_watch', watchedOn: null, progress: null,
        })
        expect(parseWatchState({ status: 'later' })).toBeNull()
        expect(parseWatchState({ status: 'watched', watchedOn: '2026-02-31' })).toBeNull()
        expect(parseWatchState({ status: 'watching', progress: { season: 1, episode: 0 } })).toBeNull()
        expect(parseWatchState(null)).toBeNull()
    })

    it('parses title page ids', () => {
        expect(parseTitleSlug('tv-83867')).toEqual({ mediaType: 'tv', tmdbId: 83867 })
        expect(parseTitleSlug('book-1')).toBeNull()
        expect(parseTitleSlug('tv-99999999999')).toBeNull()
    })
})
