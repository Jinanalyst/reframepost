-- Reframe migration 0002: images on LinkedIn posts.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0001.
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept.

-- Photos on synced X posts (filled for posts synced from now on).
ALTER TABLE `tweets`
  ADD COLUMN `media` json NULL AFTER `used`;

-- Image files for drafts, kept until 7 days after posting (or until the post is cancelled).
-- Max 4 per post, 5 MB each. Needs max_allowed_packet >= 8M (Hostinger's default is higher).
CREATE TABLE IF NOT EXISTS `post_images` (
  `id` varchar(36) NOT NULL,
  `draft_id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `position` int NOT NULL,
  `mime` varchar(20) NOT NULL,
  `alt_text` varchar(1000) NOT NULL DEFAULT '',
  `bytes` int NOT NULL,
  `data` mediumblob NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `post_images_draft_idx` (`draft_id`, `position`),
  KEY `post_images_created_idx` (`created_at`)
);
