---
name: pplan
description: "Plans before building and helps decide: asks the user the questions that change the design (grill-me), researches the options, gets one challenger's second opinion on costly choices, and writes one plan file the work then follows. Use for plan this, design, how should we build X, help me decide, research a question, compare options, second opinion or debate, choose an architecture, stack or pattern, or before a large task (3+ files, schema, migration, auth, shared interfaces, several steps)."
argument-hint: "<goal or feature>"
---
# Plan

A plan is cheap to fix; code built on a wrong plan is not. Keep it to one screen. No code before the user says go.

1. **Facts first, decisions to user:** read what the goal touches (code, `project.md`, `context.md`, active `memory.md` decisions; skip `superseded` rows; move expired/triggered reviews to Open questions). Look up codebase, config and external facts yourself or via parallel `researcher`s; never ask the user for facts you can verify.
2. **Grill in frontier rounds:** map the design as a decision tree. Each round asks the whole **frontier** in one message: every independent open question whose prerequisites are already settled; questions that depend on an open answer wait for a later round. Use the question format of the always-on rules (2-3 concrete options, each on its own line) so the user can answer by number (`1A, 2B, 3 ...`).
   - Wait for the user's own answers before the next round; never offer an "accept all" shortcut. If the user says "I don't understand", explain that question more simply and ask again. Recompute the frontier each round until no open question would change the plan, then confirm shared understanding before writing code or a plan.
3. **Research** each real choice (architecture, stack, data model, pattern): one `researcher` per independent question, in parallel. List only options used in industry today, favouring current standards with source and year. Judge them first by whether they cap what stronger future models can do, then by price, context and speed. Decision or research only (nothing to build): the plan file is the decision record, Steps stay empty, and work ends at the Gate.
4. **Write** `<project>/docs/ai/plans/YYYY-MM-DD-<topic>.md`:
   ```
   # Plan: <topic>
   | Date | Status | Owner |
   |---|---|---|

   **Goal:** <one sentence>
   **Done when:** <observable checks: a test passes, a count matches, a command output>

   ## Context
   <3-6 bullets: current state and constraints, with path:line>

   ## Options (only when there is a real choice)
   | Option | Used by (source, year) | Pros | Cons | Cost / risk |
   |---|---|---|---|---|

   **Choice:** <option and why, one line>

   ## Steps
   | # | Step | Files | Check | Status |
   |---|---|---|---|---|

   ## Risks
   | Risk | Effect | Mitigation / rollback |
   |---|---|---|

   ## Challenge (only after challenger)
   | Objection | Answer | Status |
   |---|---|---|

   ## Open questions
   | Question | Recommended answer |
   |---|---|
   ```
5. **Risky plans** (data, schema, auth, shared interfaces): run `reviewer` on the plan file to check the steps against its Done when (judging the Choice is step 6); fix Must fix items first. Re-review once at most; still open: move it to Open questions.
6. **Costly choice** (data model, public interface, migration, architecture, deleting features), or the user asks for a second opinion or a debate: run one `challenger` on the plan path. Answer each objection in the Challenge table: `accepted` (change the plan) or `rejected` (one line of evidence). Rejected objections go back to the same challenger once (Claude Code: continue it with SendMessage; elsewhere a new brief with its objections and your answers): it concedes or holds with new evidence. Still disputed: Open questions, with both sides.
7. **Gate:** only when every grill question has the user's own answer (a default never replaces one). Reply with a 1-2 line summary, numbered steps and the plan link, and stop for approval. Once the user says go, link the plan in `context.md`, record any decision that is hard to reverse, surprising without context and a real trade-off in `memory.md`, and run the steps.

## Running the steps
For each step: make the change; run its Check (`tester` for suites or long output; red: fix and rerun, each round needs a new fact); risky step: `reviewer` on the change, Must fix goes back to the Check; set Status to done from the real check output, never from a helper's summary. Repeat until every Done when check passes, then suggest `/review security` when auth, input handling, SQL or secrets changed, without running it.
