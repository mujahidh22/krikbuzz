ALTER TABLE commentary_jobs ADD COLUMN source text CHECK (source IN ('model','cache'));
UPDATE commentary_jobs SET source='model' WHERE line IS NOT NULL;
INSERT INTO commentary_jobs(match_id,seq) SELECT match_id,seq FROM balls ON CONFLICT DO NOTHING;

CREATE TABLE model_budget (
  day date PRIMARY KEY,
  attempts integer NOT NULL
);

CREATE TABLE model_choices (
  key text PRIMARY KEY,
  choice text NOT NULL
);

CREATE TABLE innings_summaries (
  match_id text NOT NULL,
  cycle integer NOT NULL,
  innings smallint NOT NULL,
  closing_seq bigint NOT NULL,
  highlights jsonb CHECK (jsonb_array_length(highlights)=3),
  source text CHECK (source IN ('model','cache','stats')),
  due_at timestamptz NOT NULL DEFAULT now(),
  owner uuid,
  PRIMARY KEY(match_id,cycle,innings),
  FOREIGN KEY(match_id,closing_seq) REFERENCES balls(match_id,seq)
);
CREATE INDEX summary_queue ON innings_summaries(due_at) WHERE highlights IS NULL;
INSERT INTO innings_summaries(match_id,cycle,innings,closing_seq)
  SELECT match_id,cycle,innings,seq FROM balls WHERE payload->>'transition' IS NOT NULL;
