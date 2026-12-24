// Episode progress math. Shows aren't always watched in order, so progress is
// the exact episodes seen, plus where you are: the one last marked, which
// what's up next follows on from. Pure; tests/watch.test.ts.

import type { Episode, MediaTitle, Progress, Season, WatchItem, WatchState } from './types'

export const totalEpisodes = (seasons: Season[]) => seasons.reduce((n, s) => n + s.episodes, 0)

export const isEpisodeSeen = (progress: Progress, season: number, episode: number) =>
    !!progress?.watched[season]?.includes(episode)

/** Episodes watched in one season. */
export const watchedInSeason = (season: Season, progress: Progress) =>
    (progress?.watched[season.number] ?? []).filter((e) => e <= season.episodes).length

export const watchedCount = (seasons: Season[], progress: Progress) =>
    seasons.reduce((n, s) => n + watchedInSeason(s, progress), 0)

const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const isAfter = (a: Episode, b: Episode) => a.season > b.season || (a.season === b.season && a.episode > b.episode)

/** Every episode of these seasons, in order. */
const allOf = (seasons: Season[]): Episode[] =>
    seasons.flatMap((s) => upTo(s.episodes).map((episode) => ({ season: s.number, episode })))

/** The next unwatched episode after where you are, or null when there's none.
 *  Ones skipped before that never come up by themselves. */
export function nextEpisode(seasons: Season[], progress: Progress): Episode | null {
    return allOf(seasons).find(
        (e) => !progress || (isAfter(e, progress) && !isEpisodeSeen(progress, e.season, e.episode))
    ) ?? null
}

/** All of it seen. */
export function everyEpisode(seasons: Season[]): Progress {
    const last = allOf(seasons).pop()
    if (!last) return null
    return {
        ...last,
        watched: Object.fromEntries(seasons.filter((s) => s.episodes > 0).map((s) => [s.number, upTo(s.episodes)])),
    }
}

/** These episodes of a season seen or not, with where you are at `at`. */
function withEpisodes(progress: Progress, season: number, episodes: number[], seen: boolean, at: Episode): Progress {
    const old = progress?.watched[season] ?? []
    const now = seen
        ? Array.from(new Set([...old, ...episodes])).sort((a, b) => a - b)
        : old.filter((e) => !episodes.includes(e))
    const watched = { ...progress?.watched }
    if (now.length) watched[season] = now
    else delete watched[season]

    const left = Object.entries(watched).flatMap(([s, list]) => list.map((episode) => ({ season: Number(s), episode })))
    if (!left.length) return null
    // Where you were isn't seen any more: step back to the one before it, or
    // failing that the first there is
    const position = left.find((e) => e.season === at.season && e.episode === at.episode)
        ?? left.filter((e) => isAfter(at, e)).pop() ?? left[0]
    return { ...position, watched }
}

/** Tapping an episode: only that one, on or off. Marking it is where you are now. */
export function tapEpisode(progress: Progress, season: number, episode: number): Progress {
    const seen = !isEpisodeSeen(progress, season, episode)
    const here = { season, episode }
    return withEpisodes(progress, season, [episode], seen, seen || !progress ? here : progress)
}

/** Tapping a season's box: all of it, or none if it was all seen. Marking an
 *  earlier season is catching the list up, so it doesn't move where you are. */
export function tapSeason(progress: Progress, season: Season): Progress {
    const end = { season: season.number, episode: season.episodes }
    const seen = watchedInSeason(season, progress) < season.episodes
    return withEpisodes(progress, season.number, upTo(season.episodes), seen, !progress || (seen && isAfter(end, progress)) ? end : progress)
}

/** The unwatched run right before where you are, in the same season: offered as
 *  one tap after marking, say, episode 7 first. Null = none. */
export function skippedBefore(progress: Progress): { season: number; from: number; to: number } | null {
    if (!progress) return null
    const { season, episode } = progress
    let from = episode
    while (from > 1 && !isEpisodeSeen(progress, season, from - 1)) from--
    return from < episode ? { season, from, to: episode - 1 } : null
}

export function fillSkipped(progress: Progress): Progress {
    const gap = skippedBefore(progress)
    if (!progress || !gap) return progress
    return withEpisodes(progress, gap.season, upTo(gap.to).slice(gap.from - 1), true, progress)
}

/** Nothing left after where you are, though earlier ones may be skipped. */
export const isCaughtUp = (item: Pick<WatchItem, 'title' | 'progress'>) =>
    !!item.progress && !nextEpisode(item.title.seasons, item.progress)

type Seen = { title: MediaTitle; progress: Progress }
type SeasonsSeen = { title: Pick<MediaTitle, 'seasons'>; progress: Progress }

/** The season you've started and not finished: the one up next is in, once
 *  something in it is seen. Null between seasons, however many are left. */
export function seasonUnderway({ title, progress }: SeasonsSeen): Season | null {
    const next = progress && nextEpisode(title.seasons, progress)
    const season = next && title.seasons.find((s) => s.number === next.season)
    return season && watchedInSeason(season, progress) > 0 ? season : null
}

/** The season underway, when its episode names should be asked for: never have
 *  been, or the next one had none yet and the show is still running. */
export function seasonToName({ title, progress }: { title: Pick<MediaTitle, 'seasons' | 'endYear'>; progress: Progress }): number | null {
    const season = seasonUnderway({ title, progress })
    const next = nextEpisode(title.seasons, progress)
    if (!season || !next) return null
    const known = season.names && (title.endYear !== null || season.names[next.episode - 1])
    return known ? null : season.number
}

/** Newer seasons, with the episode names we already had. */
export const keepNames = (fresh: Season[], old: Season[]): Season[] =>
    fresh.map((s) => {
        const names = s.names ?? old.find((o) => o.number === s.number)?.names
        return names ? { ...s, names } : s
    })

/** Nothing skipped, stopped or still to come. A movie, or a show whose
 *  episodes we don't know, always is. */
export const isAllSeen = ({ title, progress }: Seen) =>
    title.mediaType === 'movie' || !progress || watchedCount(title.seasons, progress) >= totalEpisodes(title.seasons)

/**
 * A saved state by today's rule: a show is being watched only in the middle of
 * a season. Older saves said so for any show with episodes left; between
 * seasons those are watched, on no known date.
 */
export function settled<T extends WatchState>(state: T, title: MediaTitle): T {
    if (state.status !== 'watching' || !title.seasons.length) return state
    if (!state.progress) return { ...state, status: 'to_watch' }
    return seasonUnderway({ title, progress: state.progress }) ? state : { ...state, status: 'watched', watchedOn: null }
}

/**
 * The item's new state after its progress moves. In the middle of a season
 * it's being watched, wherever it was before; finishing one (any, not only the
 * last) makes it watched, on `finishedOn` (null = no date) unless it already was.
 */
export function withProgress(item: WatchItem, progress: Progress, finishedOn: string | null): WatchState {
    if (!progress) return { status: 'to_watch', watchedOn: null, progress }
    if (seasonUnderway({ title: item.title, progress })) return { status: 'watching', watchedOn: null, progress }
    return { status: 'watched', watchedOn: item.status === 'watched' ? item.watchedOn : finishedOn, progress }
}

/** The item's new state after its status is set by hand. `watchedOn` is for
 *  marking watched; null = no date. */
export function withStatus(item: WatchState & Pick<WatchItem, 'title'>, status: WatchItem['status'], watchedOn: string | null): WatchState {
    if (status === item.status) {
        return { status, watchedOn: item.watchedOn, progress: item.progress }
    }
    if (status === 'watched') {
        // Done with it, seasons skipped on the way stay skipped
        return { status, watchedOn, progress: isCaughtUp(item) ? item.progress : everyEpisode(item.title.seasons) }
    }
    // To see (more of) it: your place is kept, unless there's no more to see
    return { status, watchedOn: null, progress: isAllSeen(item) ? null : item.progress }
}

/** Not going on with it: watched, as far as you got. */
export const withStopped = (item: Pick<WatchItem, 'progress'>, today: string): WatchState =>
    ({ status: 'watched', watchedOn: today, progress: item.progress })
