-- Reframe migration 0009: reference library.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0008.
-- Running it again is harmless. Works on MySQL 8 and MariaDB 10.6+. Existing data is kept. Dates are DATETIME holding UTC.
--
-- Until this has run, generation works as before and simply skips the reference step;
-- the admin page /admin/references says the table is missing.

-- Hand-picked posts whose structure the writer may borrow. The writer only ever sees shape_json, never raw_text.
--   origin:     'curated' = added by an admin, 'own' = one of a user's own well-performing posts
--   shape_json: how the post is built (opening, paragraphs, moves, ending), no wording
--   embedding:  Float32 vector of `message`, made with embed_model (e.g. voyage-4-lite)
--   status:     'pending' | 'approved' | 'rejected'  (only 'approved' rows are used)
CREATE TABLE IF NOT EXISTS `reference_posts` (
  `id` varchar(36) NOT NULL,
  `owner_user_id` varchar(36) NULL,
  `origin` varchar(10) NOT NULL DEFAULT 'curated',
  `platform` varchar(12) NOT NULL DEFAULT 'linkedin',
  `message` varchar(500) NOT NULL DEFAULT '',
  `kind` varchar(12) NOT NULL DEFAULT 'update',
  `shape_json` json NULL,
  `embedding` mediumblob NULL,
  `embed_model` varchar(40) NULL,
  `source_url` varchar(500) NULL,
  `raw_text` text NOT NULL,
  `metrics_json` json NULL,
  `status` varchar(10) NOT NULL DEFAULT 'pending',
  `created_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `reference_posts_status_idx` (`status`, `origin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
