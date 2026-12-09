# Plan: rules and docs optimization
| Date | Status | Owner |
|---|---|---|
| 2026-12-09 | pass 1 done; Claude smoke and pass 2 open | Radu (delegated: "do it all, as you see fit") |

**Goal:** cut always-on rule words and doc drift without losing behaviour, and stop the guard blocking text that only names a risky word.
**Done when:** `node --test` passes; `node install.mjs --check` exits 0; always.md is ~1,300-1,350 words (pass 1 reached 1,484 without losing behaviour); memory.md is under 6,000 characters (1.5k tokens at chars/4); a test fails when context.md > 500 words or memory.md >= 6,000 characters; the smoke prompt passes in Kiro and Claude Code before and after.

## Context
- always.md is 1,632 words: Replies 416, Safety 265, Code 229, Helpers 192, Understanding 157, Writing 154, Workspace 122, Honesty 74.
- A researcher mapped every Safety clause to the guard: force-push, SSH, `down -v`, Hostinger/Atlassian MCP, `.env`, `personal/`, `.mdenc`, vault `Personal/` and every ask are enforced and tested; PRODUCTION reads, rows + rollback, `_test` DB, history rewrite without force, token masking, customer data and vault passwords are not.
- data skills cite "always-on rules, Safety: Databases" (skills/data/platforms.md:35, test-tiers.md:23), so the Databases label stays.
- memory.md is 8,349 characters (~2,090 tokens); context.md is ~490 words.
- Guard noise seen live this session: a delete-function name in a `Select-String | ForEach-Object` command (guard.mjs:550 tests the whole command, not the stage); the words staging/compose in a PowerShell list (guard.mjs:51 matches `compose` anywhere in a stage).
- Baseline 2026-12-09: CI for `3c676f3` green 11/11; Kiro smoke 5/5 (rules, skills, tester v24.19.0, force-push blocked, no browser tool); Claude Code headless run failed: monthly spend limit reached.

## Options
Decided by the agent on the user's delegation, using the recommendations from grill round 1.

| Question | Choice | Why |
|---|---|---|
| Q1 always.md target | C: cut only what keeps its behaviour now (~1,300-1,350), second pass after smoke | 1,100 needs Helpers/Code lines moved into skills, which load only on a match |
| Q2 Safety | B: one line names what the guard blocks; full text for what it does not | The agent still avoids the attempt; ~100 words saved |
| Q3 Explain simply | B: stays in always.md, compressed | Asked in plain chat, where no skill loads |
| Q4 Token measure | A: chars/4, so memory.md < 6,000 characters | Common estimate; stricter on backtick-heavy rows |
| Q5 Guard noise | A: per-stage checks with quoted text removed, inline code and text piped into an interpreter still checked | Both live blocks were search commands, so a commit-only fix misses them |

**Choice:** the five rows above.

## Steps
| # | Step | Files | Check | Status |
|---|---|---|---|---|
| 1 | Baseline smoke + CI | - | CI 11/11, Kiro 5/5; Claude blocked by spend limit | done (Claude open) |
| 2 | always.md: one cap-exemption line (questions, closing lines, Decision Defense, review findings, files); merge list/cap bullets and explain bullets; drop the "pause before coding" duplicate of Decide before; Safety per Q2; shorter helper-pick line | rules/always.md | 1,632 -> 1,484 words; reviewer: no behaviour lost after 2 wording fixes | done (target ~1,350 missed: the rest needs pass 2) |
| 3 | memory.md: move 2026-12-08 change-log rows, 2026-12-01 study-notes row, VS Code 1.147 facts row, and the 2026-11-27 subfolder bug (duplicate of the Copilot guard decision) to memory-archive.md; Kiro relative-path row skipped (recorded in the archived v2.1 row, `{{HOOK}}` in install) | docs/ai/memory.md, memory-archive.md | 8,349 -> 5,820 characters | done |
| 4 | context.md: merge the work-laptop rows and the three branch bullets | docs/ai/context.md | ~490 -> 305 words | done |
| 5 | Cap test | install.test.mjs | fails at 505 words (temporary edit, restored) | done |
| 6 | Guard: delete-function check per stage with quotes removed (whole command when text or a here-string goes into an interpreter); `INLINE` accepts flag clusters (`node -pe`, `python -Bc`); compose hard stop needs docker/podman in the command; `personal/` check skips a `-m` message of commit, tag, merge, stash or notes | hooks/guard.mjs, guard.test.mjs | reviewer found 3 bypasses in the first version, all fixed with rows; `node --test` 52/52 | done |
| 7 | `node --test`, reviewer on the diff, `node install.mjs`, `--check`, smoke again | - | 52/52; install 3 writes; `--check` exit 0; this Kiro chat: force-push blocked, the 2 false blocks now run | done except smoke in a new Kiro chat and Claude Code |
| 8 | Pass 2 (Q1 C): Code (218 words) and Helpers lines into agents or skills only where the reader always loads them | rules/always.md | after both smoke runs pass | todo |

## Risks
| Risk | Effect | Mitigation / rollback |
|---|---|---|
| A cut rule line had no other enforcer | Behaviour lost silently | Researcher map + reviewer per removed line; `git checkout rules/always.md` |
| Guard per-stage check misses a delete hidden in quoted text of a non-interpreter stage | A delete runs without the ask | Tests keep `node -e`, `python -c`, `pwsh -c "[IO.File]::Delete"`, `echo ... | node`; tools' own delete asks remain |
| memory.md rows moved that someone still needs | Decision rationale harder to find | Rows moved unchanged to the archive, linked from Topics |

## Open questions
| Question | Recommended answer |
|---|---|
| Claude Code smoke (before and after) | User runs it when the spend limit resets or is raised |
