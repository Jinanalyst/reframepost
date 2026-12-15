CREATE TABLE IF NOT EXISTS growth_profiles (
 user_id varchar(36) PRIMARY KEY, profile json NOT NULL, started datetime NOT NULL, completed json NOT NULL
);
CREATE TABLE IF NOT EXISTS growth_links (
 id varchar(36) PRIMARY KEY, user_id varchar(36) NOT NULL, draft_id varchar(36) NULL,
 title varchar(200) NOT NULL, destination text NOT NULL, created datetime NOT NULL,
 INDEX growth_owner(user_id,created)
);
CREATE TABLE IF NOT EXISTS growth_events (
 id varchar(64) PRIMARY KEY, user_id varchar(36) NOT NULL, link_id varchar(36) NOT NULL,
 kind varchar(32) NOT NULL, amount int NOT NULL, visitor varchar(64), at_time datetime NOT NULL,
 INDEX growth_period(user_id,at_time)
);
CREATE TABLE IF NOT EXISTS growth_reports (
 cache_key varchar(120) PRIMARY KEY, content json NOT NULL
);
