CREATE TABLE balls (
  match_id text NOT NULL REFERENCES matches(id),
  seq bigint NOT NULL CHECK (seq > 0),
  cycle integer NOT NULL,
  innings smallint NOT NULL CHECK (innings IN (1, 2)),
  over_no smallint NOT NULL CHECK (over_no BETWEEN 1 AND 5),
  attempt integer NOT NULL CHECK (attempt > 0),
  payload jsonb NOT NULL,
  PRIMARY KEY (match_id, seq),
  UNIQUE (match_id, cycle, innings, over_no, attempt)
);
