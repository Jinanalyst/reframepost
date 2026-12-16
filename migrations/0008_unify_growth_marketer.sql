-- Run once after 0007 with profile edits paused. DDL commits separately.
ALTER TABLE marketer_profiles
  MODIFY business_name VARCHAR(500) NOT NULL DEFAULT '',
  MODIFY website VARCHAR(500) NOT NULL DEFAULT '',
  ADD onboarding_start DATETIME NULL,
  ADD legacy_completed JSON NULL,
  ADD industry VARCHAR(500) NOT NULL DEFAULT '',
  ADD pain_points VARCHAR(500) NOT NULL DEFAULT '',
  ADD competitors VARCHAR(500) NOT NULL DEFAULT '',
  ADD call_to_action VARCHAR(500) NOT NULL DEFAULT '',
  ADD weekly_frequency VARCHAR(1) NOT NULL DEFAULT '';

START TRANSACTION;
UPDATE marketer_profiles SET onboarding_start = updated_at;
INSERT INTO marketer_profiles
  (user_id, business_name, website, description, audience, goals, industry, pain_points, competitors, call_to_action, weekly_frequency,
   channels, differentiation, tone, past_activity, updated_at, onboarding_start, legacy_completed)
SELECT g.user_id,
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Business Name"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Website URL"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Product Description"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Target Audience"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Main Business Goal"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Industry"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Customer Pain Points"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Main Competitors"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Call to Action"')), 'null'), ''),
  COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(g.profile, '$."Weekly Posting Frequency"')), 'null'), ''),
  JSON_ARRAY('LinkedIn'), '', '', '', g.started, g.started, g.completed
FROM growth_profiles AS g
WHERE 1 = 1
ON DUPLICATE KEY UPDATE
  business_name = IF(TRIM(marketer_profiles.business_name) = '', VALUES(business_name), marketer_profiles.business_name),
  website = IF(TRIM(marketer_profiles.website) = '', VALUES(website), marketer_profiles.website),
  description = IF(TRIM(marketer_profiles.description) = '', VALUES(description), marketer_profiles.description),
  audience = IF(TRIM(marketer_profiles.audience) = '', VALUES(audience), marketer_profiles.audience),
  goals = IF(TRIM(marketer_profiles.goals) = '', VALUES(goals), marketer_profiles.goals),
  industry = IF(TRIM(marketer_profiles.industry) = '', VALUES(industry), marketer_profiles.industry),
  pain_points = IF(TRIM(marketer_profiles.pain_points) = '', VALUES(pain_points), marketer_profiles.pain_points),
  competitors = IF(TRIM(marketer_profiles.competitors) = '', VALUES(competitors), marketer_profiles.competitors),
  call_to_action = IF(TRIM(marketer_profiles.call_to_action) = '', VALUES(call_to_action), marketer_profiles.call_to_action),
  weekly_frequency = IF(TRIM(marketer_profiles.weekly_frequency) = '', VALUES(weekly_frequency), marketer_profiles.weekly_frequency),
  onboarding_start = VALUES(onboarding_start),
  legacy_completed = VALUES(legacy_completed);
COMMIT;

-- Keep historical rows readable. Single-statement triggers need no DELIMITER changes.
CREATE TRIGGER growth_profiles_no_insert BEFORE INSERT ON growth_profiles
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Use marketer_profiles';
CREATE TRIGGER growth_profiles_no_update BEFORE UPDATE ON growth_profiles
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Use marketer_profiles';
CREATE TRIGGER growth_profiles_no_delete BEFORE DELETE ON growth_profiles
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Use marketer_profiles';
