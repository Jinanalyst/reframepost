-- Reframe migration 0004: X Autopilot (admin only).
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0003.
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept. Nothing about LinkedIn posting changes.
-- All date columns are DATETIME holding UTC.
-- Deploy order: run this BEFORE deploying the new app code.

-- 1. Remember which scopes each X connection granted (Autopilot needs tweet.write + media).
ALTER TABLE `x_accounts`
  ADD COLUMN `scopes` varchar(255) NULL AFTER `newest_tweet_id`;

-- 2. Projects (one brand each).
CREATE TABLE IF NOT EXISTS `autopilot_projects` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `name` varchar(120) NOT NULL,
  `website` varchar(255) NOT NULL DEFAULT '',
  `brief` text NOT NULL,
  `audience` text NOT NULL,
  `tone` text NOT NULL,
  `never_say` json NOT NULL,
  `status_note` text NOT NULL,
  `timezone` varchar(64) NOT NULL DEFAULT 'Asia/Seoul',
  `post_times` json NOT NULL,
  `posts_per_day` int NOT NULL DEFAULT 2,
  `active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `autopilot_projects_user_idx` (`user_id`)
);

-- 3. Posts. States: draft | approved | publishing | posted | failed | needs_check.
CREATE TABLE IF NOT EXISTS `autopilot_posts` (
  `id` varchar(36) NOT NULL,
  `project_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `kind` varchar(12) NOT NULL DEFAULT 'import',
  `text` text NOT NULL,
  `status` varchar(12) NOT NULL DEFAULT 'draft',
  `scheduled_at` datetime NULL,
  `approved_at` datetime NULL,
  `claim_token` varchar(36) NULL,
  `locked_at` datetime NULL,
  `x_post_id` varchar(40) NULL,
  `x_url` varchar(255) NULL,
  `dry_run` tinyint(1) NOT NULL DEFAULT 0,
  `cost_usd` double NOT NULL DEFAULT 0,
  `error` varchar(500) NULL,
  `posted_at` datetime NULL,
  `like_count` int NULL,
  `reply_count` int NULL,
  `repost_count` int NULL,
  `view_count` int NULL,
  `metrics_at` datetime NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `autopilot_posts_due_idx` (`status`, `scheduled_at`),
  KEY `autopilot_posts_project_idx` (`project_id`, `status`),
  KEY `autopilot_posts_claim_idx` (`claim_token`)
);

-- 4. One optional image per post (JPG/PNG, max 5 MB).
CREATE TABLE IF NOT EXISTS `autopilot_images` (
  `post_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `name` varchar(255) NOT NULL DEFAULT '',
  `mime` varchar(20) NOT NULL,
  `alt_text` varchar(1000) NOT NULL DEFAULT '',
  `bytes` int NOT NULL,
  `data` mediumblob NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`post_id`)
);

-- 5. Pause switch, rate limit and notices.
CREATE TABLE IF NOT EXISTS `autopilot_settings` (
  `user_id` varchar(36) NOT NULL,
  `paused` tinyint(1) NOT NULL DEFAULT 0,
  `pause_reason` varchar(500) NULL,
  `rate_limited_until` datetime NULL,
  `rate_limit_reason` varchar(500) NULL,
  `notice` varchar(500) NULL,
  PRIMARY KEY (`user_id`)
);

-- 6. Monthly spend (estimated USD), checked against the cap before every post.
CREATE TABLE IF NOT EXISTS `autopilot_spend` (
  `user_id` varchar(36) NOT NULL,
  `month` char(7) NOT NULL,
  `usd` double NOT NULL DEFAULT 0,
  `test_usd` double NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`, `month`)
);
