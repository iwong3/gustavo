-- Migration 00049: expense_tax_refund
-- Created: 2026-11-29
--
-- Tax-free shopping: an expense can carry the tax-free company handling its
-- refund (Global Blue, Planet, …) and the refund amount. Refunds land on a
-- credit card, so the amount is USD only.
--
-- An expense is "tax free" when tax_refund_company is set. The company is free
-- TEXT (no lookup table): the form's dropdown offers every name already used,
-- across all trips, and accepts new ones. Debts split on the net cost
-- (USD value − tax_refund_usd); spend totals stay gross.
--
-- Both columns nullable, no backfill — existing expenses aren't tax free.

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS tax_refund_company TEXT,
    ADD COLUMN IF NOT EXISTS tax_refund_usd NUMERIC(12,2)
        CHECK (tax_refund_usd IS NULL OR tax_refund_usd >= 0);
