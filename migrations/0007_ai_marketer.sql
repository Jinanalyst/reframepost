-- Reframe migration 0007: AI Marketer (business profile, strategy, daily tasks, chat, Content Studio, AI usage).
-- Run ONCE on an existing database (phpMyAdmin → your database → SQL tab → Go), after 0006.
-- Works on MySQL 8 and MariaDB 10.6+. Only adds tables; existing data and posting are unchanged.
-- All date-time columns are DATETIME holding UTC. Deploy order: run this BEFORE deploying the new app code.

CREATE TABLE IF NOT EXISTS `marketer_profiles` (
  `user_id` varchar(36) NOT NULL,
  `business_name` varchar(120) NOT NULL DEFAULT '',
  `website` varchar(255) NOT NULL DEFAULT '',
  `description` text NOT NULL,
  `audience` text NOT NULL,
  `goals` text NOT NULL,
  `channels` json NOT NULL,
  `differentiation` text NOT NULL,
  `tone` varchar(255) NOT NULL DEFAULT '',
  `past_activity` text NOT NULL,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`)
);

CREATE TABLE IF NOT EXISTS `marketer_plans` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `strategy` json NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `marketer_plans_user_idx` (`user_id`, `created_at`)
);

CREATE TABLE IF NOT EXISTS `marketer_tasks` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `day` date NOT NULL,
  `dedupe_key` varchar(191) NOT NULL,
  `category` varchar(20) NOT NULL,
  `title` varchar(200) NOT NULL,
  `description` text NOT NULL,
  `objective` varchar(255) NOT NULL,
  `priority` varchar(8) NOT NULL,
  `channel` varchar(40) NOT NULL,
  `action` text NOT NULL,
  `action_kind` varchar(20) NOT NULL,
  `queries` json NULL,
  `status` varchar(8) NOT NULL DEFAULT 'todo',
  `completed_at` datetime NULL,
  `source` varchar(8) NOT NULL DEFAULT 'daily',
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `marketer_tasks_day_uq` (`user_id`, `day`, `dedupe_key`),
  KEY `marketer_tasks_user_idx` (`user_id`, `day`)
);

CREATE TABLE IF NOT EXISTS `marketer_days` (
  `user_id` varchar(36) NOT NULL,
  `day` date NOT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`, `day`)
);

CREATE TABLE IF NOT EXISTS `marketer_messages` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `role` varchar(10) NOT NULL,
  `content` text NOT NULL,
  `actions` json NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `marketer_messages_user_idx` (`user_id`, `created_at`)
);

CREATE TABLE IF NOT EXISTS `marketer_content` (
  `id` varchar(36) NOT NULL,
  `user_id` varchar(36) NOT NULL,
  `task_id` varchar(36) NULL,
  `source` varchar(10) NOT NULL DEFAULT 'studio',
  `source_note` text NULL,
  `kind` varchar(10) NOT NULL,
  `channel` varchar(40) NOT NULL,
  `title` varchar(200) NOT NULL DEFAULT '',
  `text` text NOT NULL,
  `status` varchar(10) NOT NULL DEFAULT 'draft',
  `approved_at` datetime NULL,
  `scheduled_post_id` varchar(36) NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `marketer_content_user_idx` (`user_id`, `updated_at`)
);

CREATE TABLE IF NOT EXISTS `marketer_usage` (
  `user_id` varchar(36) NOT NULL,
  `day` date NOT NULL,
  `calls` int NOT NULL DEFAULT 0,
  `input_tokens` int NOT NULL DEFAULT 0,
  `output_tokens` int NOT NULL DEFAULT 0,
  `usd` double NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`, `day`)
);
