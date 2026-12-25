CREATE TABLE matches (
  id text PRIMARY KEY,
  teams text[] NOT NULL CHECK (cardinality(teams) = 2),
  last_seq bigint NOT NULL DEFAULT 0 CHECK (last_seq >= 0),
  next_tick_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  state jsonb
);
