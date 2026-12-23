-- Migration 00054: watch_lists
-- Created: 2026-12-22
--
-- Watch lists you can share. Everyone has a built-in "Watchlist"; anyone can
-- make more, with participants, roles and visibility as on trips.
--
-- Tables: watch_lists, watch_list_participants, title_ratings
-- Changes: watchlist_items belongs to a list, not a person; users can pin a list
--
-- Status, date and progress are shared by everyone on a list. Ratings aren't:
-- each person has one per title, wherever it's listed, so they move out of
-- watchlist_items into title_ratings (rating NULL = cleared).
--
-- Items saved so far move into their owner's built-in Watchlist. Other people
-- get theirs when they first open Watch (lib/watch/lists.ts).

CREATE TABLE watch_lists (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        TEXT NOT NULL,
    is_builtin  BOOLEAN NOT NULL DEFAULT false,     -- can't be renamed or deleted
    visibility  TEXT NOT NULL DEFAULT 'all_users',  -- 'participants' | 'all_users'
    created_by  BIGINT NOT NULL REFERENCES users(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(), -- also the concurrency token
    deleted_at  TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_watch_lists_builtin
    ON watch_lists (created_by) WHERE is_builtin AND deleted_at IS NULL;

CREATE TABLE watch_list_participants (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    list_id     BIGINT NOT NULL REFERENCES watch_lists(id),
    user_id     BIGINT NOT NULL REFERENCES users(id),
    role        TEXT NOT NULL DEFAULT 'viewer',     -- 'owner' | 'admin' | 'editor' | 'viewer'
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ,
    left_at     TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_watch_list_participants_list_user
    ON watch_list_participants (list_id, user_id) WHERE left_at IS NULL;
CREATE INDEX idx_watch_list_participants_user
    ON watch_list_participants (user_id) WHERE left_at IS NULL;

CREATE TABLE title_ratings (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id     BIGINT NOT NULL REFERENCES users(id),
    title_id    BIGINT NOT NULL REFERENCES media_titles(id),
    rating      TEXT,                               -- 'down' | 'up' | 'two_up'
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ,
    UNIQUE (user_id, title_id)
);

-- Existing items → each owner's Watchlist
INSERT INTO watch_lists (name, is_builtin, created_by)
SELECT 'Watchlist', true, user_id FROM watchlist_items GROUP BY user_id;

INSERT INTO watch_list_participants (list_id, user_id, role)
SELECT id, created_by, 'owner' FROM watch_lists;

INSERT INTO title_ratings (user_id, title_id, rating)
SELECT user_id, title_id, rating FROM watchlist_items
WHERE rating IS NOT NULL AND deleted_at IS NULL;

ALTER TABLE watchlist_items ADD COLUMN list_id BIGINT REFERENCES watch_lists(id);
UPDATE watchlist_items i SET list_id = l.id FROM watch_lists l WHERE l.created_by = i.user_id;
ALTER TABLE watchlist_items ALTER COLUMN list_id SET NOT NULL;

DROP INDEX idx_watchlist_items_user_title;
ALTER TABLE watchlist_items DROP COLUMN rating;
ALTER TABLE watchlist_items RENAME COLUMN user_id TO added_by;
CREATE UNIQUE INDEX idx_watchlist_items_list_title
    ON watchlist_items (list_id, title_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_watchlist_items_title
    ON watchlist_items (title_id) WHERE deleted_at IS NULL;

-- The list Watch opens on; NULL (or one they can't see any more) = their Watchlist
ALTER TABLE users ADD COLUMN pinned_watch_list_id BIGINT REFERENCES watch_lists(id);

CREATE TRIGGER set_watch_lists_updated_at
    BEFORE UPDATE ON watch_lists FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_watch_lists
    AFTER INSERT OR UPDATE OR DELETE ON watch_lists FOR EACH ROW EXECUTE FUNCTION audit_trigger_func();
CREATE TRIGGER set_watch_list_participants_updated_at
    BEFORE UPDATE ON watch_list_participants FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_watch_list_participants
    AFTER INSERT OR UPDATE OR DELETE ON watch_list_participants FOR EACH ROW EXECUTE FUNCTION audit_trigger_func();
CREATE TRIGGER set_title_ratings_updated_at
    BEFORE UPDATE ON title_ratings FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER audit_title_ratings
    AFTER INSERT OR UPDATE OR DELETE ON title_ratings FOR EACH ROW EXECUTE FUNCTION audit_trigger_func();
