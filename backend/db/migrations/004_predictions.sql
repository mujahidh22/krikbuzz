CREATE TABLE predictions (
  match_id text NOT NULL REFERENCES matches(id),
  cycle integer NOT NULL,
  innings smallint NOT NULL CHECK (innings IN (1,2)),
  over_no smallint NOT NULL CHECK (over_no BETWEEN 1 AND 5),
  user_id uuid NOT NULL REFERENCES users(id),
  bucket text NOT NULL CHECK (bucket IN ('0-5','6-10','11+')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(match_id,cycle,innings,over_no,user_id)
);
CREATE INDEX personal_picks ON predictions(match_id,cycle,user_id);

CREATE TABLE outbox (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id),
  event jsonb NOT NULL
);
