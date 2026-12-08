# {{PROJECT}} memory

Thin index of project-wide decisions and recurring bugs (keep under ~1.5k tokens). Split deep playbooks or ticket histories into `memory/<topic>.md` and link them in Topics; move superseded rows to `memory-archive.md`.

## Topics

| Topic | File | When to read |
|---|---|---|

## Decisions

Add a row only when all three hold: hard to reverse, surprising without context, and a real trade-off. Review = when to re-check: a date or a trigger with how to measure it ("table > 1M rows: `SELECT COUNT(*)` on DEV"); `-` when none. When it fires: re-confirm with a new Review, or add the new decision and mark this row `superseded <date>`.

| Date | Decision | Reason | Review |
|---|---|---|---|

## Bugs

| Date | Symptom | Cause | Fix / status |
|---|---|---|---|
