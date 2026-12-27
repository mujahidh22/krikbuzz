# F014 · Wicket notifications

Baseline `223051a`. Support opt-in background alerts, deduplication, revocation and safe handling of expired subscriptions.

Implemented signed, empty Web Push and short-lived inboxes without another package. Migration 008 persists a VAPID key, browser subscriptions and individual deliveries. PostgreSQL tests verified opt-in authorization, endpoint restriction, signature validation, concurrent claiming, duplicate registration, transient retry, expired subscription removal and opt-out. External push delivery still requires a supported device and a real subscription.

In 320 px Chrome against a temporary PostgreSQL schema, simulated denied permission, accepted a test subscription with the real public key, signed out and disabled alerts. The API returned 204 for both actions and the subscription appeared then disappeared in PostgreSQL. Teardown exposed [B007](../bugs/B007-fixture-shutdown.md).
