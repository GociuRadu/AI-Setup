---
name: pplan
description: "Plans before building and helps decide: asks the user the questions that change the design (grill-me), researches the options, gets one challenger's second opinion on costly choices, and writes one plan file the work then follows. Use for plan this, design, how should we build X, help me decide, research a question, compare options, second opinion or debate, choose an architecture, stack or pattern, or before a large task (3+ files, schema, migration, auth, shared interfaces, several steps)."
argument-hint: "<goal or feature>"
---
# Plan

A plan is cheap to fix; code built on a wrong plan is not. Keep it to one screen. No code before the user says go.

1. **Read** what the goal touches: code, `project.md`, `context.md`, `memory.md` decisions; skip `superseded` rows; one whose review date passed or trigger is met goes to Open questions (re-confirm or supersede) before the plan builds on it.
2. **Grill the user** before planning: ask the questions whose answers change the design (goal, users and volume, constraints, what must not change, what done looks like), all the questions still open in one numbered batch, each in plain words with one concrete example from the case and your recommended answer. "I don't understand" is not an answer: explain that question more simply and ask it again. After each round, drop what the answers settled and add what they opened; stop when no open question would change the plan.
3. **Research** each real choice (architecture, stack, data model, pattern): one `researcher` per question, in parallel. List only options used in industry today, favouring current, widely adopted standards, each with its source and year. Judge them first by whether they cap what stronger future models can do, then by price, context and speed. Decision or research only (nothing to build): the plan file is the decision record, Steps stay empty, and the work ends at the Gate.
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
7. **Gate:** only when every grill question has the user's own answer (a default never replaces one); present one decision at a time, as to a solution architect: the options, trade-offs and one recommendation, with why it wins and when the runner-up would win instead, so the user learns the reasoning, not only the answer. Reply with a 1-2 line summary, numbered steps and the plan link, and stop for approval. Once the user says go, link the plan in `context.md` and run the steps.

## Running the steps
For each step: make the change; run its Check (`tester` for suites or long output; red: fix and rerun, each round needs a new fact); risky step: `reviewer` on the change, Must fix goes back to the Check; set Status to done from the real check output, never from a helper's summary. Repeat until every Done when check passes.
