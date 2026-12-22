-- Migration 00053: watchlist
-- Created: 2026-12-22
--
-- Watch: a private movie + TV list per person.
--
-- Tables: media_titles, watchlist_items
--
-- media_titles is a shared cache of TMDB (+ OMDb scores) data, one row per
-- movie or show whoever saved it — like place_details. It isn't user data:
-- no audit, no soft delete, and rows are re-fetched once they're stale
-- (fetched_at; see lib/watch/titles.ts).
--
-- watchlist_items is what a person saved. Progress is a position ("watched
-- up to S2 E3"), not a row per episode; both NULL = nothing watched yet.
-- status / rating are TEXT, validated in the API (lib/watch/types.ts).

CREATE TABLE media_titles (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    media_type        TEXT NOT NULL,              -- 'movie' | 'tv'
    tmdb_id           INTEGER NOT NULL,
    imdb_id           TEXT,
    title             TEXT NOT NULL,
    release_year      INTEGER,
    end_year          INTEGER,                    -- shows that ended
    runtime_minutes   INTEGER,                    -- movies
    genres            TEXT[] NOT NULL DEFAULT '{}',
    overview          TEXT,
    poster_path       TEXT,                       -- TMDB path, e.g. /abc.jpg
    seasons           JSONB NOT NULL DEFAULT '[]', -- [{number, year, episodes}]
    creators          TEXT[] NOT NULL DEFAULT '{}', -- director(s) / created by
    top_cast          TEXT[] NOT NULL DEFAULT '{}',
    trailer_key       TEXT,                       -- YouTube video id
    providers         TEXT[] NOT NULL DEFAULT '{}', -- US subscription services
    imdb_rating       NUMERIC(3,1),
    rt_score          INTEGER,
    fetched_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    scores_fetched_at TIMESTAMPTZ,                -- NULL = OMDb never answered
    UNIQUE (media_type, tmdb_id)
);

CREATE TABLE watchlist_items (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id          BIGINT NOT NULL REFERENCES users(id),
    title_id         BIGINT NOT NULL REFERENCES media_titles(id),
    status           TEXT NOT NULL DEFAULT 'to_watch', -- 'to_watch' | 'watching' | 'watched'
    rating           TEXT,                        -- 'down' | 'up' | 'two_up'
    watched_on       DATE,
    progress_season  INTEGER,
    progress_episode INTEGER,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ,
    deleted_at       TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_watchlist_items_user_title
    ON watchlist_items (user_id, title_id) WHERE deleted_at IS NULL;

CREATE TRIGGER set_watchlist_items_updated_at
    BEFORE UPDATE ON watchlist_items
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER audit_watchlist_items
    AFTER INSERT OR UPDATE OR DELETE ON watchlist_items
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_func();
