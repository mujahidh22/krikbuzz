# Rollback

**F001 baseline** — Local commit `0724e75` is the documentation-only snapshot before application edits. Stop the project with `docker compose down` and retain volumes. Revert the F001 code commit if necessary. The baseline contains no runnable service.

1. Check the working tree and identify the affected work item. Preserve unrelated changes and database backups.
2. Revert only that change or restore its specific files from the recorded known-good revision. Keep the session records up to date.
3. Stop incompatible writers before any schema recovery. Do not delete a database volume or reset delivery history. Prefer a compatible corrective migration.
4. Recheck startup, health and demo sequence continuity where available. Record what was restored, tests and remaining risks in the handover.

**F002 baseline** — `70eec0e` runs the health service. Stop the new writer, revert its application changes and rebuild. Retain the additive history tables and cursor. Check health, rerun setup and compare the match head before re-enabling a writer.
