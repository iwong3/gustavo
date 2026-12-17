-- Migration 00052: home_opens_on
-- Created: 2026-12-16
--
-- Which page Home opens on: 'trips' or 'health' (TEXT, validated in the
-- preferences API). Home is two pages you swipe between; people who have
-- never used Health only get Trips, so the default is 'trips'.

ALTER TABLE users ADD COLUMN IF NOT EXISTS home_opens_on TEXT NOT NULL DEFAULT 'trips';
