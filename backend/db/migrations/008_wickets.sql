CREATE TABLE push_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  private_key jsonb NOT NULL
);

CREATE TABLE push_subscriptions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  match_id text NOT NULL REFERENCES matches(id),
  endpoint text NOT NULL,
  UNIQUE(match_id, endpoint)
);

CREATE TABLE wicket_alerts (
  subscription_id bigint NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  seq bigint NOT NULL,
  due_at timestamptz DEFAULT now(),
  attempts smallint NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes',
  PRIMARY KEY(subscription_id,seq)
);
CREATE INDEX alert_due ON wicket_alerts(due_at) WHERE due_at IS NOT NULL;
CREATE INDEX alert_expiry ON wicket_alerts(expires_at);
