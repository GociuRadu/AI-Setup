---
name: pr
description: "Writes a scannable pull request title and body: smallest visual Summary, Before/After Evidence, Merge Danger (one-way/two-way door + blast radius) and Not tested, respecting any repo PR template. Use when opening a PR, writing or updating a PR description, or preparing a branch for review."
argument-hint: "[base branch or PR focus]"
---
# Pull Request

Make the PR body scannable in 30 seconds before the reviewer opens the diff. Never auto-merge.

1. **Pre-flight:** check current branch (warn if on `main`/`master`), inspect `git diff --merge-base <base>` (default `main`) and commit list; stop and say so if the diff is empty. Check `.github/pull_request_template.md` (or `.github/PULL_REQUEST_TEMPLATE.md`) and any linked spec/plan.
2. **Respect repo templates:** if the repo has a PR template, fill its sections and include Summary, Evidence and Merge Danger inside or directly under it rather than fighting it.
3. **Draft the PR** (skip preambles; keep prose brief):
   - **Title:** under 70 characters, imperative, states the user-visible or system change.
   - **`## Summary`:** pick the smallest visual that makes the shape clear, placed next to 1-2 lines of text: a `diff` sketch (file tree, call tree, component tree or control flow), a shallow tree, pseudocode, or a Mermaid `sequenceDiagram`. Use one visual, rarely two.
   - **`## Evidence`:** concrete Before and After, never just "tests pass". Prefer a screenshot for UI changes, or the exact test/command output that failed before and passes now.
   - **`## Merge Danger`:**
     - **Door:** `two-way` (cheap rollback) or `one-way` (destructive migration, public contract break, external side effects, data rewrite) + 1-line rollback note. Be skeptical of calling your own change `two-way`.
     - **Blast Radius:** one word or short scope (for example: `local-skill`, `API consumers`, `DB schema`) + optional 1-line ramification.
   - **`## Not tested`:** real gaps or `None` (only when actually verified).
4. **Output:** print the title and markdown body ready to copy-paste. If the user asks to open a draft PR: run `gh pr create --draft` when `gh` is available (never merge); otherwise print the repo's compare URL and exact `gh` command.
