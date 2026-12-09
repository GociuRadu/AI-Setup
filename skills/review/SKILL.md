---
name: review
description: "Looks at existing code in 4 modes: review (code review, PR, audit, security, bloat), bug (wrong result, duplicates, exception, failing test or load, bug report), analyze (explain or document code, a flow or folder), debt (list shortcuts). Chat first; HTML report when asked."
argument-hint: "[review | review security | bug | analyze | debt] <files, folder, symptom or question>"
---
# Review

Look at what exists and prove each claim. Change nothing unless asked (a fix request in the same message counts).

## Pick the mode
Named in the request, else from the words; unclear: `review`.

| Mode | Work | Verdict |
|---|---|---|
| `review` | Scope: the named files, else `git diff HEAD` (on a branch also `<main>...HEAD`); verify the ref resolves and the diff is non-empty before spawning `reviewer`, which judges the Code and Spec/Goal axes separately; give it the plan, ticket or goal when one exists. Run no suites unless asked (`tester` when you do). Large change (10+ code files) or folder audit: one `researcher` per area, then `reviewer`. **Security** only when the user asks (`/review security` or the word security): the `security` helper on the same scope; asked for security alone, skip `reviewer`. Before showing a Must fix or High finding, re-read its lines yourself and drop what does not hold. | `ready` / `fix first` / `needs your decision` |
| `bug` | The steps below. | `cause proven` / `unproven` / `fixed` |
| `analyze` | Read code, tests and config; wide scope: one `researcher` per area. Facts only as far as evidence goes; unverified: **U** and what would confirm it. | none |
| `debt` | List every `shortcut:` comment (a deliberate shortcut that names its limit) with the command below. One table row per marker: path:line, limit, upgrade trigger; no trigger named: `no-trigger`. Chat only. | `<N> markers, <M> with no trigger` |

`debt` command, run in the project repo: `git grep --no-index --exclude-standard -nE "(#|//|--|/[*]) ?shortcut:"`

**Open review** (shared by every tool and by `/handoff`): after a `fix first` verdict from `reviewer` or `security`, you write its Must fix and Should fix findings to `<project>/docs/ai/reports/open-review-<branch or topic>.md` as `| # | Finding | Where | Status |` and links it under Open work in `context.md`. A later review of the same scope gives that file to the helpers and updates each Status (`fixed` / `not fixed`); once all are fixed, set the file's first line to `Closed <date>` and remove its `context.md` line.

## Bug
1. **Contain:** bad data still flowing on PRODUCTION: first propose containment (pause the trigger or job) for the user to run.
2. **Known first:** `memory.md` and known issues.
3. **Reproduce & minimise:** one side-effect-free command that shows the exact symptom (red), then cut unrelated inputs until every remaining part is load-bearing. Cannot reproduce: the cause is **unproven**; say what would prove it.
4. **Hypotheses:** test 3-5, ranked, one at a time. Wrong data: counts per stage, key uniqueness, NULL keys, casts, join fan-out. Tag debug output `[DEBUG-xxxx]` and remove it by searching the tag.
5. **Fix (when asked):** a test for the reported case, proven red before the fix (if a temporary mutation was used to prove it red, verify the mutation ran before reverting it); then fix the root cause once in shared code after grepping callers; both green. Dropping bad rows or a catch-all is a workaround: call it that.
6. A cause that was not obvious gets a row in the project's `memory.md`.

Every finding has a concrete case ("this input gives this wrong result") and `path:line`, a command output or a count, in plain words a reader new to the code follows. No style taste, no "consider".

## Output
**Chat first:** verdict or answer in line 1, then the top findings numbered across levels (so the user can say "fix 2 and 5"), at most 3 unless asked for all, then the report path.

**Report** on request, and by default for a folder audit or a proven bug: built per [report.md](report.md). Branch, PR and status reviews stay in chat unless asked for a report. `<skill dir>` is the folder holding this file (`.claude/skills/review`, `.github/skills/review` or `.kiro/skills/review`).

| Mode | Sections, in order | Picture |
|---|---|---|
| `review` | Finding cards (High first), What the change does (1 line), Next steps; Not checked in Evidence | `tree` of changed files, `!` on risky ones |
| `bug` | Symptom `Expected \| Observed \| Where \| Since \| Affected`, Root cause (2-4 lines + evidence), Fix `File \| Change` + regression test + data repair draft (rows, rollback), Next steps. Incident: Timeline `Time (UTC) \| Event`, Why it was not caught | `flow` with the failing stage `!`, or `bars` of counts per stage |
| `analyze` | How it works, Components `Part \| Role \| Where`, Questions (`### Q ·` cards with a proposal), Risks (1 line each), Next steps | `graph`, `flow` or `seq`; `compare` for today vs after |
| `analyze` of numbers (runs, metrics, loads, counts) | Result (per-item table), What it means (the limit or risk the numbers imply), Next steps; ids, sources and the calculation in Evidence | `bars` of the values; `compare` for the two readings |

**Style:** [report.md](report.md) owns the layout and the build enforces its limits. One point it does not cover:
- **The "so what":** add at least 1 finding the data implies but does not show (noise wider than the decision margin, a threshold missed, the stage that loses rows). Never only restate the numbers.

PR description: use the `pr` skill.
