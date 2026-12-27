# F011 · Innings highlights

Baseline `223051a`. Store exactly three grounded highlights after each innings. Refresh snapshots, replay and live screens.

Added a leased queue on innings close, grounded selection of three distinct facts, outbox delivery and snapshot recovery. Backfilled all eight completed local innings with three highlights each (four direct selections and four reused). Tests checked invalid IDs, duplicates, a one-wide chase, a single event and snapshot readback.

At local shutdown all 11 completed innings had highlights, with four direct selections and seven reused. Chrome refreshed the summary for closing ball 339 after an offline reload.
