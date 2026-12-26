CREATE TABLE commentary_jobs (
  match_id text NOT NULL,
  seq bigint NOT NULL,
  due_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  attempts integer NOT NULL DEFAULT 0,
  owner uuid,
  line text,
  PRIMARY KEY (match_id,seq),
  FOREIGN KEY (match_id,seq) REFERENCES balls(match_id,seq)
);
CREATE INDEX commentary_ready ON commentary_jobs(due_at) WHERE line IS NULL;
CREATE INDEX game_balls ON balls(match_id,cycle,seq);
