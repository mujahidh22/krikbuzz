CREATE TABLE chat_attempts (
  user_id uuid NOT NULL REFERENCES users(id),
  sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chat_user_window ON chat_attempts(user_id,sent_at);
CREATE TABLE chat_messages (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id),
  user_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL CHECK (length(body) BETWEEN 1 AND 400),
  sent_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX chat_history ON chat_messages(match_id,id DESC);
