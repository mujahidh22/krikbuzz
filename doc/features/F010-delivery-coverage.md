# F010 · Commentary coverage

Baseline `223051a`. Replace hourly sampling with persisted, validated model choices per outcome. Verify retry safety and count completed delivery lines.

Migration 007 backfilled old delivery jobs. Reuse mode validates the exact permitted wording, separates player data and persists a shared UTC budget. An invalid reply leaves a retryable job. The real configured free model produced choices for all 288 existing deliveries (18 direct lines and 270 reused). The PostgreSQL tests covered changed batters, invalid wording and delayed work. Unique provider calls for every delivery exceed the free allowance.

After the production browser run the local database contained 399 balls and 399 validated lines (18 direct, 381 reused). The daily counter stood at 20 attempts, shared with summaries. The budget test verified a miss was blocked at 24 while a cached delivery still completed.
