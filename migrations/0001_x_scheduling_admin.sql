-- Reframe migration 0001: admin role, X sync, scheduled posts, API usage.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go).
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept.
-- All new date columns are DATETIME holding UTC.

-- 1. Existing tables ---------------------------------------------------------

ALTER TABLE `users`
  ADD COLUMN `role` varchar(10) NOT NULL DEFAULT 'user' AFTER `name`;

ALTER TABLE `drafts`
  ADD COLUMN `tweet_id` varchar(32) NULL AFTER `user_id`,
  ADD COLUMN `format` varchar(10) NULL AFTER `tweet_id`,
  ADD COLUMN `hook` text NULL AFTER `format`,
  ADD COLUMN `body` text NULL AFTER `hook`;

ALTER TABLE `linkedin_accounts`
  ADD COLUMN `name` varchar(255) NULL AFTER `expires_at`;

-- 2. New tables --------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `scheduled_posts` (
  `id` varchar(36) NOT NULL,
  `draft_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `scheduled_at` datetime NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `attempts` int NOT NULL DEFAULT 0,
  `next_attempt_at` datetime NULL,
  `claim_token` varchar(36) NULL,
  `locked_at` datetime NULL,
  `linkedin_post_urn` varchar(128) NULL,
  `last_error` varchar(500) NULL,
  `posted_at` datetime NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `scheduled_posts_draft_uq` (`draft_id`),
  KEY `scheduled_posts_due_idx` (`status`, `scheduled_at`),
  KEY `scheduled_posts_user_idx` (`user_id`),
  KEY `scheduled_posts_claim_idx` (`claim_token`)
);

CREATE TABLE IF NOT EXISTS `x_accounts` (
  `user_id` varchar(36) NOT NULL,
  `x_user_id` varchar(32) NOT NULL,
  `username` varchar(64) NOT NULL,
  `access_token_enc` text NOT NULL,
  `refresh_token_enc` text NULL,
  `expires_at` datetime NULL,
  `last_synced_at` datetime NULL,
  `newest_tweet_id` varchar(32) NULL,
  `last_error` varchar(255) NULL,
  `connected_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  KEY `x_accounts_sync_idx` (`last_synced_at`)
);

CREATE TABLE IF NOT EXISTS `tweets` (
  `id` varchar(32) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `text` text NOT NULL,
  `created_at` datetime NOT NULL,
  `like_count` int NOT NULL DEFAULT 0,
  `retweet_count` int NOT NULL DEFAULT 0,
  `reply_count` int NOT NULL DEFAULT 0,
  `quote_count` int NOT NULL DEFAULT 0,
  `bookmark_count` int NOT NULL DEFAULT 0,
  `impression_count` int NOT NULL DEFAULT 0,
  `score` double NOT NULL DEFAULT 0,
  `used` tinyint(1) NOT NULL DEFAULT 0,
  `fetched_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `tweets_user_score_idx` (`user_id`, `score`)
);

CREATE TABLE IF NOT EXISTS `api_usage` (
  `user_id` varchar(36) NOT NULL,
  `month` char(7) NOT NULL,
  `x_tweets_read` int NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`, `month`)
);

-- 3. Move the old queue into scheduled_posts ---------------------------------
-- drafts.scheduled_at / posted_at were written by the app as UTC wall-clock values,
-- so they are copied as-is. Rows stuck in 'posting' become failed (we can't know if they went out).

INSERT INTO `scheduled_posts` (`id`, `draft_id`, `user_id`, `scheduled_at`, `status`, `attempts`, `linkedin_post_urn`, `last_error`, `posted_at`, `created_at`)
SELECT UUID(), d.`id`, d.`user_id`,
       COALESCE(d.`scheduled_at`, d.`posted_at`, d.`created_at`),
       CASE d.`status` WHEN 'scheduled' THEN 'pending' WHEN 'posted' THEN 'posted' ELSE 'failed' END,
       d.`attempts`, d.`linkedin_post_urn`,
       CASE d.`status` WHEN 'posting' THEN 'Interrupted while posting. Check LinkedIn before retrying.' ELSE d.`error` END,
       d.`posted_at`, d.`created_at`
FROM `drafts` d
WHERE d.`status` IN ('scheduled', 'posting', 'posted', 'failed')
  AND NOT EXISTS (SELECT 1 FROM `scheduled_posts` s WHERE s.`draft_id` = d.`id`);

UPDATE `drafts` SET `status` = 'failed' WHERE `status` = 'posting';
