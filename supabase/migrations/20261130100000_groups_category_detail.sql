-- The specific value behind a group's category: which city for "city",
-- which profession group for "industry", which graduation year for
-- "class_year", the topic for "interest". Null for "other" and for groups
-- created before this column existed.
ALTER TABLE groups ADD COLUMN IF NOT EXISTS category_detail TEXT;
