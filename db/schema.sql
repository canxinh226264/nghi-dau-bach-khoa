-- Schema SQLite riêng cho Nghỉ đâu Bách Khoa (tài khoản, đánh giá, mức đông, cache Google Places)
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  is_seed INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags_json TEXT NOT NULL DEFAULT '[]',
  comment TEXT NOT NULL DEFAULT '',
  crowd INTEGER CHECK (crowd IS NULL OR crowd IN (1, 2, 3)),
  photo_url TEXT,
  day_vn TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reviews_place ON reviews(place_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reviews_user_day ON reviews(user_id, place_id, day_vn);

CREATE TABLE IF NOT EXISTS review_flags (
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  reporter_key TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (review_id, reporter_key)
);

CREATE TABLE IF NOT EXISTS crowd_reports (
  id TEXT PRIMARY KEY,
  place_id TEXT NOT NULL,
  level INTEGER NOT NULL CHECK (level IN (1, 2, 3)),
  reporter_key TEXT NOT NULL,
  slot INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (place_id, reporter_key, slot)
);
CREATE INDEX IF NOT EXISTS idx_crowd_place_time ON crowd_reports(place_id, created_at DESC);

CREATE TABLE IF NOT EXISTS google_places_cache (
  place_id TEXT PRIMARY KEY,
  google_place_id TEXT,
  payload_json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
