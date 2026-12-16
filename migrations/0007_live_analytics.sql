-- Reframe migration 0007: purchase value for live Analytics & conversions.
-- Run ONCE (phpMyAdmin → your database → SQL tab → Go), after 0006. Existing data is kept.
-- Run it BEFORE deploying the new app code (the new code reads growth_events.value_cents).
ALTER TABLE `growth_events` ADD COLUMN `value_cents` int NULL AFTER `amount`;
