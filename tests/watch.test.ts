import { describe, expect, it, vi } from 'vitest'

import { filterToWatch, filterWatched, groupByMonth, isToWatch, isWatching, lengthText, partSeenText, resumeText, runtimeText, searchItems, servicesOf, sortToWatch, sortWatched, watchedKind, yearsText } from '../lib/watch/list'
import { fetchScores, mapScores } from '../lib/watch/omdb'
import {
    everyEpisode, fillSkipped, keepNames, nextEpisode, seasonToName, seasonUnderway, settled, skippedBefore, tapEpisode, tapSeason, watchedCount,
    withProgress, withStatus, withStopped,
} from '../lib/watch/progress'
import { oneOfEach, serviceLink } from '../lib/watch/services'
import { parseTitleSlug, parseWatchState } from '../lib/watch/state'
import { fetchProviderLogos, mapDetails, mapEpisodeNames, mapSearch } from '../lib/watch/tmdb'
import type { MediaTitle, Progress, WatchItem } from '../lib/watch/types'
import { fetchServicePaths, mapServicePaths } from '../lib/watch/wikidata'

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
    it('is being watched only in the middle of a season', () => {
        const status = (progress: Progress, over = {}) => withProgress(item(over), progress, TODAY)
        expect(status(at({ 1: [1] }))).toMatchObject({ status: 'watching', watchedOn: null })
        // Season 1 done, season 2 not started
        expect(status(at({ 1: [1, 2, 3] }))).toMatchObject({ status: 'watched', watchedOn: TODAY })
        expect(status(ALL)).toMatchObject({ status: 'watched', watchedOn: TODAY })
        expect(status(null)).toMatchObject({ status: 'to_watch', watchedOn: null })
        // From anywhere, an episode of a new season brings it back
        const next = at({ 1: [1, 2, 3], 2: [1] })
        for (const from of ['to_watch', 'watched'] as const) expect(status(next, { status: from }).status).toBe('watching')
    })

    it('stays in the season underway when an earlier one is marked', () => {
        expect(seasonUnderway(item({ progress: at({ 1: [2], 2: [1] }, 1, 2) }))?.number).toBe(1)
        expect(seasonUnderway(item({ progress: at({ 1: [3], 2: [1] }, 1, 3) }))?.number).toBe(2)
        expect(withProgress(item(), tapSeason(at({ 2: [1] }), seasons[0]), TODAY).status).toBe('watching')
    })

    it('a season skipped on purpose stays skipped; marking it later keeps the date', () => {
        const latest = at({ 2: [1, 2] })
        const done = item(withProgress(item(), latest, TODAY))
        expect(done).toMatchObject({ status: 'watched', progress: latest })
        expect(withProgress(done, tapSeason(latest, seasons[0]), '2026-12-30')).toEqual({ status: 'watched', watchedOn: TODAY, progress: ALL })
    })

    it('a whole season marked at once is watched on no date', () => {
        expect(withProgress(item(), tapSeason(null, seasons[0]), null)).toMatchObject({ status: 'watched', watchedOn: null })
    })

    it('un-marking the last episode of a watched show moves it back to Watching', () => {
        const watched = item({ status: 'watched', watchedOn: '2026-01-01', progress: ALL })
        expect(withProgress(watched, tapEpisode(ALL, 2, 2), TODAY)).toMatchObject({
            status: 'watching', watchedOn: null,
        })
    })

    it('maybe later and not for me both keep your place', () => {
        const progress = at({ 1: [1, 2] })
        expect(withStatus(item({ progress }), 'to_watch', TODAY)).toEqual({ status: 'to_watch', watchedOn: null, progress })
        const stopped = item(withStopped(item({ progress }), TODAY))
        expect(stopped).toMatchObject({ status: 'watched', watchedOn: TODAY, progress })
        expect(partSeenText(stopped)).toBe('Stopped at S1 E2')
        // Seasons left to see: back to Coming soon, place kept
        const some = item({ status: 'watched', progress: at({ 1: [1, 2, 3] }) })
        expect(withStatus(some, 'to_watch', TODAY).progress).toEqual(some.progress)
    })

    it('settles older saves: between seasons is watched, on no known date', () => {
        const old = (progress: Progress) => settled({ status: 'watching' as const, watchedOn: null, progress }, title())
        expect(old(at({ 1: [1] })).status).toBe('watching')
        expect(old(at({ 1: [1, 2, 3] }))).toMatchObject({ status: 'watched', watchedOn: null })
        expect(old(null).status).toBe('to_watch')
        expect(settled({ status: 'watching', watchedOn: null, progress: null }, title({ mediaType: 'movie', seasons: [] })).status).toBe('watching')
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
    it('filters titles to watch by any of the picked types, genres and services', () => {
        const items = [
            item({ title: title({ genres: ['Drama', 'Crime'], providers: ['Paramount+ Amazon Channel'] }) }),
            item({ id: '2', title: title({ mediaType: 'movie', genres: ['Comedy'], providers: ['Hulu', 'Paramount Plus'] }) }),
            item({ id: '3', title: title({ mediaType: 'movie', genres: [] }) }),
        ]
        const ids = (over: Partial<Parameters<typeof filterToWatch>[1]>) =>
            filterToWatch(items, { kinds: [], genres: [], services: [], ...over }).map((i) => i.id)
        expect(ids({})).toEqual(['1', '2', '3'])
        expect(ids({ genres: ['Crime', 'Comedy'] })).toEqual(['1', '2'])
        expect(ids({ kinds: ['movie'], genres: ['Drama'] })).toEqual([])
        // One service, however each title names it; A–Z, not most common first
        expect(servicesOf(items)).toEqual([{ key: 'hulu', name: 'Hulu' }, { key: 'paramount plus', name: 'Paramount Plus' }])
        expect(ids({ services: ['paramount plus'] })).toEqual(['1', '2'])
    })

    it('sorts titles to watch, newest added first; no score goes last either way', () => {
        const items = [9, null, 7].map((imdbRating, i) => item({ id: String(i), title: title({ imdbRating }) }))
        const ids = (...by: [Parameters<typeof sortToWatch>[1], ('asc' | 'desc')?]) => sortToWatch(items, ...by).map((i) => i.id)
        expect(ids('added')).toEqual(['0', '1', '2'])
        expect(ids('added', 'asc')).toEqual(['2', '1', '0'])
        // Seen and put back on: from then, not from when it was first saved
        const again = item({ id: 'again', status: 'watched', againAt: '2026-12-20T00:00:00.000Z' })
        expect(sortToWatch([...items, again], 'added')[0].id).toBe('again')
        expect(ids('imdb')).toEqual(['0', '2', '1'])
        expect(ids('imdb', 'asc')).toEqual(['2', '0', '1'])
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

    it('sorts watched titles; ones with no score go last, ties by latest watched', () => {
        const watched = (id: string, name: string, imdbRating: number | null, watchedOn: string | null) =>
            item({ id, watchedOn, title: title({ title: name, imdbRating }) })
        const items = [
            watched('1', 'dune', null, '2026-12-03'),
            watched('2', 'Élite', 8, null),
            watched('3', 'Andor', 8, '2026-11-08'),
            watched('4', 'Fargo', 9.1, '2025-01-01'),
        ]
        const ids = (...by: [Parameters<typeof sortWatched>[1], ('asc' | 'desc')?]) => sortWatched(items, ...by).map((i) => i.id)
        expect(ids('date')).toEqual(['1', '3', '4', '2'])
        expect(ids('title')).toEqual(['3', '1', '2', '4'])
        expect(ids('imdb')).toEqual(['4', '3', '2', '1'])
        expect(ids('imdb', 'asc')).toEqual(['3', '2', '4', '1'])
        expect(ids('date', 'asc')).toEqual(['4', '3', '1', '2'])
        expect(ids('title', 'desc')).toEqual(['4', '2', '1', '3'])
        expect(groupByMonth(items, 'asc').map((g) => g.key)).toEqual(['2025-01', '2026-11', '2026-12', ''])
    })

    it('shows watched movies or shows, by any of the picked ratings', () => {
        const items = [
            item({ ratings: [{ userId: '1', rating: 'up' }] }),
            item({ id: '2', title: title({ mediaType: 'movie' }), ratings: [{ userId: '1', rating: 'down' }] }),
            item({ id: '3', title: title({ mediaType: 'movie' }) }),
        ]
        const ids = (...[kind, ratings]: [Parameters<typeof filterWatched>[1]['kind'], Parameters<typeof filterWatched>[1]['ratings']]) =>
            filterWatched(items, { kind, ratings }).map((i) => i.id)
        expect(ids('tv', [])).toEqual(['1'])
        expect(ids('movie', [])).toEqual(['2', '3'])
        expect(ids('movie', ['up', 'down'])).toEqual(['2'])
        expect(ids('movie', ['up'])).toEqual([])
    })

    it('opens Watched on movies, unless only shows are watched', () => {
        const show = item({})
        const movie = item({ id: '2', title: title({ mediaType: 'movie' }) })
        expect(watchedKind([show, movie], null)).toBe('movie')
        expect(watchedKind([show], null)).toBe('tv')
        expect(watchedKind([], null)).toBe('movie')
        expect(watchedKind([show, movie], 'tv')).toBe('tv')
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

    it('says how much of a show was seen, and where to pick it up', () => {
        const many = title({ seasons: Array.from({ length: 6 }, (_, i) => ({ number: i + 1, year: null, episodes: 2 })) })
        const seen = (...n: number[]) => ({ title: many, progress: at(Object.fromEntries(n.map((x) => [x, [1, 2]]))) })
        expect(partSeenText(seen(1))).toBe('Season 1 of 6')
        expect(partSeenText(seen(1, 2, 3, 5))).toBe('Seasons 1–3, 5 of 6')
        expect(partSeenText(seen(1, 2, 3, 4, 5, 6))).toBeNull()
        expect(partSeenText({ title: many, progress: null })).toBeNull()
        expect(partSeenText({ title: many, progress: at({ 1: [2] }) })).toBe('1 of 12 episodes')
        expect(resumeText(seen(1, 3))).toBe('Next: season 4')
        expect(resumeText({ title: many, progress: at({ 1: [1] }) })).toBe('S1 · 1/2')
        expect(resumeText({ title: many, progress: null })).toBeNull()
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

    it('reads episode names in order, leaving out stand-ins', () => {
        expect(mapEpisodeNames({ episodes: [
            { episode_number: 3, name: 'Episode 3' }, { episode_number: 1, name: 'Kassa' }, { episode_number: 2, name: null },
        ] })).toEqual(['Kassa', '', ''])
        expect(mapEpisodeNames({})).toEqual([])
    })

    it('asks for names only in the middle of a season, once', () => {
        const named = (names?: string[]) => [{ ...seasons[0], names }, seasons[1]]
        const ask = (names: string[] | undefined, endYear: number | null, progress: Progress) =>
            seasonToName({ title: { seasons: named(names), endYear }, progress })
        expect(ask(undefined, 2025, at({ 1: [1] }))).toBe(1)
        expect(ask(undefined, 2025, null)).toBeNull()
        expect(ask(undefined, 2025, at({ 1: [1, 2, 3] }))).toBeNull()
        expect(ask(['A', 'B', 'C'], null, at({ 1: [1] }))).toBeNull()
        // The next one had no name yet: worth asking again only while it runs
        expect(ask(['A', '', ''], null, at({ 1: [1] }))).toBe(1)
        expect(ask(['A'], null, at({ 1: [1] }))).toBe(1)
        expect(ask([], 2025, at({ 1: [1] }))).toBeNull()
    })

    it('keeps episode names when a show is refreshed', () => {
        const old = [{ ...seasons[0], names: ['A'] }]
        expect(keepNames([{ ...seasons[0], episodes: 4 }, seasons[1]], old)).toEqual([{ ...seasons[0], episodes: 4, names: ['A'] }, seasons[1]])
        expect(keepNames([{ ...seasons[0], names: ['B'] }], old)[0].names).toEqual(['B'])
    })

    it('reads scores, treating N/A and missing as none', () => {
        expect(mapScores({ imdbRating: '8.5', Ratings: [{ Source: 'Rotten Tomatoes', Value: '99%' }] })).toEqual({
            imdbRating: 8.5, rtScore: 99,
        })
        expect(mapScores({ imdbRating: 'N/A', Ratings: [] })).toEqual({ imdbRating: null, rtScore: null })
    })

    it('shows each streaming service once, itself over a channel of it', () => {
        expect(oneOfEach(['Apple TV Amazon Channel', 'Apple TV'])).toEqual(['Apple TV'])
        expect(oneOfEach(['Paramount Plus Premium', 'Paramount Plus Essential', 'Paramount+ Amazon Channel'])).toEqual(['Paramount Plus Premium'])
        expect(oneOfEach(['Netflix', 'Netflix Standard with Ads', 'Hulu'])).toEqual(['Netflix', 'Hulu'])
        // Only sold as a channel: still worth showing
        expect(oneOfEach(['Shudder Amazon Channel'])).toEqual(['Shudder Amazon Channel'])
    })

    it('opens the title where its page is known, else the service', () => {
        const paths = { netflix: 'title/1', hulu: 'series/x' }
        expect(serviceLink('Netflix', paths)).toEqual({ service: 'Netflix', web: 'https://www.netflix.com/title/1', app: 'nflx://www.netflix.com/title/1' })
        expect(serviceLink('Hulu', paths)).toEqual({ service: 'Hulu', web: 'https://www.hulu.com/series/x' })
        expect(serviceLink('Netflix', null)?.app).toBe('nflx://')
        expect(serviceLink('Peacock Premium', undefined)?.service).toBe('Peacock')
        // A channel plays in the app it's sold through
        expect(serviceLink('HBO Max Amazon Channel', { hbo: 'show/x' })).toEqual(serviceLink('Amazon Prime Video', null))
        expect(serviceLink('Shudder', paths)).toBeNull()
    })

    it("reads Wikidata's service ids, skipping ones the apps don't take", async () => {
        const uuid = '05eb6a8e-90ed-4947-8c0b-e6536cbddd5f'
        const raw = (rows: [string, string][]) => ({ results: { bindings: rows.map(([p, id]) => ({ p: { value: `http://www.wikidata.org/prop/direct/${p}` }, id: { value: id } })) } })
        expect(mapServicePaths(raw([
            ['P6467', `the-bear-${uuid}`], ['P6467', uuid], ['P1874', '80057281'], ['P1874', '2'],
            ['P8298', 'series/urn:hbo:series:GWuk'], ['P7596', 'https://www.disneyplus.com/x'], ['P9751', 'umc.cmc.abc1'],
        ]))).toEqual({ hulu: `series/${uuid}`, netflix: 'title/80057281', apple: 'show/umc.cmc.abc1' })
        expect(mapServicePaths({})).toEqual({})

        vi.spyOn(console, 'error').mockImplementation(() => {})
        vi.stubGlobal('fetch', async () => new Response('busy', { status: 429 }))
        expect(await fetchServicePaths('tv', 1, null)).toBeNull()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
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
        const againAt = '2026-12-25T10:00:00.000Z'
        expect(parseWatchState({ status: 'watched', againAt })).toMatchObject({ againAt })
        expect(parseWatchState({ status: 'to_watch', againAt })).not.toHaveProperty('againAt')
        expect(parseWatchState({ status: 'watched', againAt: 'soon' })).toBeNull()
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
