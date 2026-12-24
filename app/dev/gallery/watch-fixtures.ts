import { titleSlug } from '@/lib/watch/state'
import type { MediaTitle, TitleSearchResult, WatchItem, WatchList } from '@/lib/watch/types'
import { localDateString } from 'utils/time'

// No posterPath: the gallery stays offline, and shows the no-cover fallback
const title = (t: Partial<MediaTitle> & Pick<MediaTitle, 'mediaType' | 'tmdbId' | 'title'>): MediaTitle => ({
    year: null, genres: [], posterPath: null, imdbId: null, endYear: null, runtimeMinutes: null,
    overview: null, seasons: [], creators: [], cast: [], trailerKey: null, providers: [],
    imdbRating: null, rtScore: null, ...t,
})

let nextId = 1
const item = (t: MediaTitle, over: Partial<WatchItem> = {}): WatchItem => ({
    id: String(nextId++), listId: '1', slug: titleSlug(t), status: 'to_watch', rating: null, watchedOn: null, progress: null,
    createdAt: '2026-12-01T12:00:00.000Z', title: t,
    ratings: over.rating ? [{ userId: '1', rating: over.rating }] : [], ...over,
})

export const ivan = { id: '1', firstName: 'Ivan', initials: 'I', iconColor: '#f7cd83' }
export const jenny = { id: '2', firstName: 'Jenny', initials: 'J', iconColor: '#b3e5fc' }
export const sam = { id: '3', firstName: 'Sam', initials: 'SK', iconColor: '#c8553d' }
export const lee = { id: '4', firstName: 'Lee', initials: 'L', iconColor: '#90a955' }

const list = (id: string, over: Partial<WatchList>): WatchList => ({
    id, name: 'Watchlist', isBuiltin: false, visibility: 'all_users', color: '#f4b6a6', createdAt: `2026-12-0${id}T12:00:00.000Z`,
    updatedAt: '2026-12-01T12:00:00.000Z', role: 'owner', participants: [{ ...ivan, role: 'owner' }], ...over,
})
export const watchLists: WatchList[] = [
    list('1', { isBuiltin: true }),
    list('2', { name: 'Horror', color: '#d3bfe8', participants: [{ ...ivan, role: 'owner' }, { ...jenny, role: 'editor' }] }),
    list('3', { name: 'Everything we said we would watch on the Japan trip', role: 'viewer', participants: [{ ...sam, role: 'owner' }, { ...ivan, role: 'viewer' }, { ...jenny, role: 'editor' }, { ...lee, role: 'viewer' }] }),
    list('4', { isBuiltin: true, role: null, color: '#a9d8f2', participants: [{ ...jenny, role: 'owner' }] }),
    list('5', { isBuiltin: true, role: 'editor', participants: [{ ...jenny, role: 'owner' }, { ...ivan, role: 'editor' }] }),
]

export const andor = item(
    title({
        mediaType: 'tv', tmdbId: 83867, title: 'Andor', year: 2022, endYear: 2025, genres: ['Sci-fi', 'Drama'],
        seasons: [{ number: 1, year: 2022, episodes: 12, names: ['Kassa', 'That Would Be Me', 'Reckoning', 'Aldhani', 'The Axe Forgets', 'The Eye', 'Announcement', 'Narkina 5', 'Nobody’s Listening!', 'One Way Out', 'Daughter of Ferrix', 'Rix Road'] }, { number: 2, year: 2025, episodes: 12 }],
        providers: ['Disney Plus'], imdbRating: 8.6, rtScore: 96, trailerKey: 'x', creators: ['Tony Gilroy'],
        cast: ['Diego Luna', 'Genevieve O’Reilly', 'Stellan Skarsgård'],
        overview: 'A thief with nothing to lose is pulled into the early rebellion against the Empire, five years before Rogue One.',
    }),
    { status: 'watching', progress: { season: 1, episode: 6, watched: { 1: [1, 2, 3, 4, 5, 6] } } }
)

export const parasite = item(
    title({
        mediaType: 'movie', tmdbId: 496243, title: 'Parasite', year: 2019, runtimeMinutes: 132,
        genres: ['Comedy', 'Thriller', 'Drama'], providers: ['HBO Max'], imdbRating: 8.5, rtScore: 99, trailerKey: 'x',
        creators: ['Bong Joon Ho'], cast: ['Song Kang-ho', 'Lee Sun-kyun', 'Cho Yeo-jeong'],
        overview: 'A struggling family talks its way, one by one, into working for a wealthy household.',
    }),
    { status: 'watched', rating: 'two_up', watchedOn: `${localDateString().slice(0, 7)}-01` }
)

const severance = item(
    title({
        mediaType: 'tv', tmdbId: 95396, title: 'Severance', year: 2022, genres: ['Drama'], providers: ['Apple TV'], imdbRating: 8.7, rtScore: 95,
        seasons: [{ number: 1, year: 2022, episodes: 9 }, { number: 2, year: 2025, episodes: 10 }],
    }),
    { status: 'watching', progress: { season: 2, episode: 9, watched: { 1: [1, 2, 3, 4, 5, 6, 7, 8, 9], 2: [1, 2, 3, 4, 5, 6, 7, 8, 9] } } }
)

/** Only some seasons seen, on purpose. */
export const horrorStory = item(
    title({
        mediaType: 'tv', tmdbId: 1413, title: 'American Horror Story', year: 2011, genres: ['Horror'], imdbRating: 7.9, rtScore: 77,
        seasons: Array.from({ length: 12 }, (_, i) => ({ number: i + 1, year: 2011 + i, episodes: 2 })),
    }),
    { status: 'watched', rating: 'up', watchedOn: `${localDateString().slice(0, 7)}-01`, progress: { season: 5, episode: 2, watched: { 1: [1, 2], 3: [1, 2], 5: [1, 2] } } }
)

export const watchItems: WatchItem[] = [
    andor,
    severance,
    // Put aside mid-season
    item(
        title({
            mediaType: 'tv', tmdbId: 136315, title: 'The Bear', year: 2022, genres: ['Drama', 'Comedy'], providers: ['Hulu'], imdbRating: 8.5, rtScore: 89,
            seasons: [{ number: 1, year: 2022, episodes: 8 }, { number: 2, year: 2023, episodes: 10 }],
        }),
        { progress: { season: 2, episode: 3, watched: { 1: [1, 2, 3, 4, 5, 6, 7, 8], 2: [1, 2, 3] } } }
    ),
    // A long season, and a long episode name
    item(
        title({
            mediaType: 'tv', tmdbId: 1100, title: 'How I Met Your Mother', year: 2005, endYear: 2014, genres: ['Comedy'], providers: ['Hulu'], imdbRating: 8.3, rtScore: 84,
            seasons: [{ number: 1, year: 2005, episodes: 122, names: [...Array.from({ length: 100 }, () => ''), 'The One Where Everyone Talks for a Very Long Time'] }],
        }),
        { status: 'watching', progress: { season: 1, episode: 100, watched: { 1: Array.from({ length: 100 }, (_, i) => i + 1) } } }
    ),
    horrorStory,
    // Given up on
    item(
        title({
            mediaType: 'tv', tmdbId: 1402, title: 'The Walking Dead', year: 2010, endYear: 2022, genres: ['Drama'], imdbRating: 8.1, rtScore: 79,
            seasons: [{ number: 1, year: 2010, episodes: 6 }, { number: 2, year: 2011, episodes: 13 }],
        }),
        { status: 'watched', rating: 'down', watchedOn: '2025-11-15', progress: { season: 2, episode: 4, watched: { 1: [1, 2, 3, 4, 5, 6], 2: [1, 2, 3, 4] } } }
    ),
    // Saved before a show between seasons counted as watched
    item(
        title({
            mediaType: 'tv', tmdbId: 126308, title: 'Shōgun', year: 2024, genres: ['Drama'],
            seasons: [{ number: 1, year: 2024, episodes: 2 }, { number: 2, year: 2026, episodes: 10 }],
        }),
        { status: 'watched', progress: { season: 1, episode: 2, watched: { 1: [1, 2] } } }
    ),
    item(title({ mediaType: 'movie', tmdbId: 666277, title: 'Past Lives', year: 2023, runtimeMinutes: 106, genres: ['Drama', 'Romance'], providers: ['Netflix'], imdbRating: 7.8, rtScore: 95 })),
    item(title({ mediaType: 'tv', tmdbId: 87108, title: 'Chernobyl', year: 2019, endYear: 2019, seasons: [{ number: 1, year: 2019, episodes: 5 }], genres: ['Drama'], providers: ['HBO Max'], imdbRating: 9.3, rtScore: 95 })),
    // IMDb only; long name
    item(title({ mediaType: 'movie', tmdbId: 545611, title: 'Dr. Strangelove or: How I Learned to Stop Worrying and Love the Bomb', year: 1964, runtimeMinutes: 95, genres: ['Comedy', 'War'], imdbRating: 8.3 })),
    // Nothing known beyond the name
    item(title({ mediaType: 'movie', tmdbId: 1, title: 'Untitled Project' })),
    parasite,
    item(title({ mediaType: 'tv', tmdbId: 1396, title: 'Breaking Bad', year: 2008, endYear: 2013, seasons: [{ number: 1, year: 2008, episodes: 7 }, { number: 2, year: 2009, episodes: 13 }], genres: ['Drama'] }), { status: 'watched', rating: 'up', watchedOn: '2025-11-22' }),
    item(title({ mediaType: 'movie', tmdbId: 841, title: 'Dune', year: 1984, genres: ['Sci-fi'], imdbRating: 6.3, rtScore: 37 }), { status: 'watched' }),
    item(title({ mediaType: 'movie', tmdbId: 120467, title: 'The Grand Budapest Hotel', year: 2014, genres: ['Comedy'] }), { status: 'watched', rating: 'down', watchedOn: '2025-11-08' }),
]

export const searchResults: TitleSearchResult[] = [
    { mediaType: 'movie', tmdbId: 693134, title: 'Dune: Part Two', year: 2024, genres: ['Sci-fi', 'Adventure'], posterPath: null },
    { mediaType: 'movie', tmdbId: 666277, title: 'Past Lives', year: 2023, genres: ['Drama'], posterPath: null },
    { mediaType: 'movie', tmdbId: 841, title: 'Dune', year: 1984, genres: ['Sci-fi'], posterPath: null },
    { mediaType: 'tv', tmdbId: 7, title: 'Something Obscure', year: null, genres: [], posterPath: null },
]
