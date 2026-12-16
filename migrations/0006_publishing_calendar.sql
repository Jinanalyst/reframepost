-- Reframe migration 0006: Publishing Calendar.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0005.
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept.
--
-- Deploy order: run this BEFORE deploying the new app code (the new code reads scheduled_posts.mode).

-- 1. Calendar columns on the publishing queue.
--    channel: the platform (only 'linkedin' today).
--    mode:    'auto'   = the server publishes through the LinkedIn API at the scheduled time.
--             'manual' = the user posts it themselves; the calendar flags it when due and they record the result.
--    post_url: link to the published post, when known.
--    cancelled_at: when the user cancelled it. Cancelled rows are kept (status 'cancelled') instead of deleted.
ALTER TABLE `scheduled_posts`
  ADD COLUMN `channel` varchar(20) NOT NULL DEFAULT 'linkedin' AFTER `user_id`,
  ADD COLUMN `mode` varchar(10) NOT NULL DEFAULT 'auto' AFTER `status`,
  ADD COLUMN `post_url` varchar(500) NULL AFTER `linkedin_post_urn`,
  ADD COLUMN `cancelled_at` datetime NULL AFTER `posted_at`;

UPDATE `scheduled_posts`
SET `post_url` = CONCAT('https://www.linkedin.com/feed/update/', `linkedin_post_urn`)
WHERE `linkedin_post_urn` IS NOT NULL AND `post_url` IS NULL;

-- 2. One row per thing that happened to a scheduled post: scheduled, rescheduled, cancelled,
--    each publish attempt (posted | retry | failed | interrupted | unapproved) and manual results.
CREATE TABLE IF NOT EXISTS `publish_events` (
  `id` varchar(36) NOT NULL,
  `scheduled_post_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `event` varchar(20) NOT NULL,
  `attempt` int NULL,
  `message` varchar(500) NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `publish_events_post_idx` (`scheduled_post_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
