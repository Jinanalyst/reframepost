-- Reframe migration 0003: nothing posts to LinkedIn without the user's approval.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0002.
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept.
--
-- Deploy order: run this BEFORE deploying the new app code (the new code reads drafts.approved_at).
-- Pause the publish cron while you run it if you can.

-- 1. When the user approved the post (UTC). NULL = draft: never approved, or edited since.
ALTER TABLE `drafts`
  ADD COLUMN `approved_at` datetime NULL AFTER `status`;

-- 2. No existing post has a recorded approval, so every queued or failed post that hasn't gone out
--    goes back to draft. Users see them under "Waiting for your approval" in the Queue.
--    'processing' rows (being sent right now) and 'posted' rows are left alone.
--    (last_error is set before status on purpose: MySQL applies SET assignments left to right.)
UPDATE `scheduled_posts`
SET `last_error` = CASE WHEN `status` = 'failed' THEN `last_error` ELSE 'Not approved yet. Approve it to schedule.' END,
    `status` = 'draft', `next_attempt_at` = NULL, `claim_token` = NULL
WHERE `status` IN ('pending', 'failed');

UPDATE `drafts`
SET `status` = 'draft', `approved_at` = NULL
WHERE `status` IN ('approved', 'scheduled', 'failed')
  AND `id` NOT IN (SELECT `draft_id` FROM `scheduled_posts` WHERE `status` = 'processing');
