-- Reframe migration 0008: Voice DNA.
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0007.
-- Already ran it as 0007_voice_dna.sql? It is the same file: nothing to do (running it again is harmless).
-- Works on MySQL 8 and MariaDB 10.6+. Existing data is kept. All date columns are DATETIME holding UTC.
--
-- Deploy order: run this BEFORE deploying the new app code.

-- 1. One Voice DNA profile per user (the style extracted from their X posts or pasted posts).
--    profile: JSON (tone, sentence_length, formality, hook_patterns, closing_patterns, signature_phrases,
--             formatting, topics, avoid, sample_posts).
--    source:  'x' = learned from synced X posts, 'paste' = learned from posts the user pasted.
CREATE TABLE IF NOT EXISTS `voice_profiles` (
  `user_id` varchar(36) NOT NULL,
  `profile` json NOT NULL,
  `source` varchar(10) NOT NULL DEFAULT 'x',
  `posts_analyzed` int NOT NULL DEFAULT 0,
  `analyzed_at` datetime NOT NULL,
  `updated_at` datetime NOT NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Every change to a profile, with the profile as it was BEFORE the change (so it can be reverted).
--    reason: analysis | manual | learned | revert
CREATE TABLE IF NOT EXISTS `voice_profile_history` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `reason` varchar(12) NOT NULL,
  `summary` varchar(1000) NOT NULL DEFAULT '',
  `before_profile` json NULL,
  `after_profile` json NOT NULL,
  `reverted_at` datetime NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `voice_history_user_idx` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. A generated LinkedIn post the user edited before approving: the generated text, the final text and a
--    small diff summary. learned_at is set once the edit was used to update the profile.
CREATE TABLE IF NOT EXISTS `voice_edits` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `draft_id` varchar(36) NULL,
  `format` varchar(10) NULL,
  `generated_text` text NOT NULL,
  `final_text` text NOT NULL,
  `diff` json NULL,
  `claim_token` varchar(36) NULL,
  `learned_at` datetime NULL,
  `created_at` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `voice_edits_user_idx` (`user_id`, `learned_at`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. API call log per user per day: X reads and AI calls.
--    kind: x_read | ai_rewrite | ai_voice_analyze | ai_voice_compare | ai_voice_learn
--    calls = requests made, units = items (e.g. posts read from X).
CREATE TABLE IF NOT EXISTS `api_calls` (
  `user_id` varchar(36) NOT NULL,
  `day` date NOT NULL,
  `kind` varchar(30) NOT NULL,
  `calls` int NOT NULL DEFAULT 0,
  `units` int NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`, `day`, `kind`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
