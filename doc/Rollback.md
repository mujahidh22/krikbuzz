# Rollback

**Initial baseline** — The workspace originally contained `doc/plan.md` and `doc/architecture.md` with no Git history. Capture a documentation baseline before application edits.

1. Check the working tree and identify the affected work item. Preserve unrelated changes and database backups.
2. Revert only that change or restore its specific files from the recorded known-good revision. Keep the session records up to date.
3. Stop incompatible writers before any schema recovery. Do not delete a database volume or reset delivery history. Prefer a compatible corrective migration.
4. Recheck startup, health and demo sequence continuity where available. Record what was restored, tests and remaining risks in the handover.
