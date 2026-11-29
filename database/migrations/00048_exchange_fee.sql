-- Migration 00048: exchange_fee
-- Created: 2026-11-29
--
-- Refunded ATM fees on currency exchanges. local_currency_received stays the
-- amount CHARGED (cash + fee), so charged / USD paid is still the market rate
-- and debts don't move. exchange_fee_local is the part of that which was a fee
-- (in the exchange's local currency): cash actually received = charged − fee,
-- and because every user's bank refunds the fee, its USD value is excluded
-- from spend totals (lib/spend.ts computeSpendAttribution).
--
-- NULL = no fee recorded ⇒ cash = charged, exactly how every existing exchange
-- already computes, so there is no backfill.

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS exchange_fee_local NUMERIC(12,2);
