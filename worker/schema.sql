-- Run once:  npx wrangler d1 execute jackgraver-stats --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS daily (
  day TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0, uniques INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS country_daily (
  day TEXT NOT NULL, country TEXT NOT NULL, uniques INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, country)
);
CREATE TABLE IF NOT EXISTS event_daily (
  day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name)
);
CREATE TABLE IF NOT EXISTS referrer_daily (
  day TEXT NOT NULL, host TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, host)
);
-- Today's visitor hashes only (deleted by the daily cron). n = hits so far today, used as the rate limit.
CREATE TABLE IF NOT EXISTS seen (
  day TEXT NOT NULL, h TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, h)
) WITHOUT ROWID;
