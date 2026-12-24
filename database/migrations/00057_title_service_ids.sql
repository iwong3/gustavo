-- Migration 00057: title_service_ids
-- Created: 2026-12-23
--
-- Where a title's page is on each streaming service, so its icon can open it:
-- {"netflix": "title/80057281", "hulu": "series/<uuid>", ...}. From Wikidata.
-- NULL = never answered for; {} = it has none.
--
-- Additive, but the new code reads the column: run it before the deploy.

ALTER TABLE media_titles ADD COLUMN IF NOT EXISTS service_ids JSONB;
