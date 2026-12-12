-- Indexes the first schema did not have. Adding an index changes no data and no behaviour,
-- and every statement here is safe to run more than once.
--
-- Run against the live database with:
--   cd api && npx wrangler d1 execute kjoser --remote --file migrations/0001_sweep_and_rating_indexes.sql
--
-- These same lines are in schema.sql, so a database created from scratch already has them.

-- Signing up and logging in both begin by clearing expired rows. Without these, each of those
-- deletes reads the whole table (confirmed with EXPLAIN QUERY PLAN: "SCAN sessions",
-- "SCAN challenges"). sessions gains a row per login and keeps it for 30 days, so that scan
-- grows with every visitor who ever logged in.
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS challenges_expires ON challenges(expires_at);

-- The averages on the cards and the one on a booking page both read activity_id and stars and
-- nothing else. reviews_activity covers (activity_id, updated_at), so the planner walks it and
-- then fetches each row for its stars. With stars in the index it reads the index alone.
-- There are no reviews in the live database yet, so this buys nothing today; it keeps the
-- rows those two queries read proportional to the reviews of one activity as they accumulate.
-- The cost is maintaining one more index when a review is written, which is rare here.
CREATE INDEX IF NOT EXISTS reviews_activity_stars ON reviews(activity_id, stars);
