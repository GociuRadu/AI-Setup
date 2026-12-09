---
applyTo: "**/*.py"
---
# Python rules

- Runtime, interpreter and test commands are in `project.md`. Detect the selected interpreter before checks; never silently create or select a virtual environment.
- Large Excel: openpyxl `read_only=True` with `iter_rows()`; `data_only=True` for cached values; a formula with no cached value reads as `None` and openpyxl does not recalculate it.
- Keep alphanumeric business keys (SAP keys) as strings; change matching normalization only with evidence.
- Tests are side-effect-free: never import a module with top-level writes or run against a connected system as a test.
