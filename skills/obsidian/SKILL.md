---
name: obsidian
description: "Writes and edits the user's Obsidian vault: notes (.md), Bases (.base), Canvas (.canvas) and settings, above all researched, illustrated study notes in code. Use for learn, teach me, study this topic or stage, or any vault note change."
argument-hint: "<topic, stage, note or change> [project]"
---
# Obsidian

The vault is plain files. Obsidian Sync is its only second copy and its only undo, so edit with care.

## Every vault file
1. **Find the vault:** `node <skill dir>/scripts/vault.mjs` prints the vault path, the notes (path and type) and the PDFs in `Books`. No vault: stop and tell the user to rerun the install, which records the vault path. Read the vault's `AGENTS.md` and the notes the change touches.
2. **The user's words stay:** add and correct, don't rewrite or delete the user's text; a section the user wrote stays theirs. New notes get no `## In my own words` section (user, 2026-12-13).
3. **Links:** renaming or moving a note keeps every `[[link]]` to it working: search each top-level folder except `Personal` for the old name (a search of the whole vault is blocked) and update the links in the same change.
4. **Check:** `node <skill dir>/scripts/vault.mjs check "<note>"` until it prints `clean`; `check` alone checks every note, base and canvas. A rule that does not fit is named in the reply, never worked around.

`<skill dir>` is the folder holding this file: `.claude/skills/obsidian`, `.github/skills/obsidian` or `.kiro/skills/obsidian` in the workspace.

| File | Read first |
|---|---|
| Note (`.md`) | [notes.md](notes.md) |
| Study note in `code` (`type: topic`) | the steps below, [notes.md](notes.md), [topic.md](topic.md) |
| Base (`.base`) | [bases.md](bases.md); every function in [bases-functions.md](bases-functions.md) |
| Canvas (`.canvas`) | [canvas.md](canvas.md); full examples in [canvas-examples.md](canvas-examples.md). |
| `.obsidian/` settings, snippets, plugins | the vault's `AGENTS.md`; no new plugin without a problem the user named |

## Study notes
Turn one stage or topic into **one** note, `code/<Topic>.md`, read top to bottom in the order of [topic.md](topic.md). Facts come from research done in this session, never from memory alone. Write in the main chat: only it sees the conversation the note comes from.

1. **Context:** when a project is named, read its `docs/ai/project.md` and `context.md` only to choose what matters; the note stays generic ([notes.md](notes.md)).
2. **Research:** one `researcher` per question, in parallel, each asked for primary sources it opened, with URL and year, at most 35 lines back. Start from [sources.md](sources.md).
   - **Standard:** how the body of knowledge and the standards define the topic; its inputs, outputs, roles and named techniques.
   - **Practice:** what teams use today, what grows or fades (surveys, Technology Radar), with year and sample.
   - **Market:** what job ads, `roadmap.sh` and interview guides ask at junior-to-mid level, and what a developer does in this stage, step by step, by level.
   - **Books:** a PDF in `Books` that covers the topic is read for those chapters (`pdftotext -f N -l M`); its pages back the facts and are linked from folded callouts.

   Open a source yourself before its fact goes into the note; popularity needs a source at most 2 years old; sources that disagree are both shown. Not opened: leave it out. The note states the fact, not who said it: no `Source:` lines, standard or survey names, quotes from standards or usage percentages in the text; a year only in the approach table's Status column.
3. **Order:** sections in learning order; each term explained where first used; the glossary holds only terms no section explains. An existing note on a term is linked, not repeated.
4. **Write** with [notes.md](notes.md) from [topic.md](topic.md). Link the topic from `code/Learning map.md` and from the previous topic's `next`. A topic with choices gets the parts that fit it, unasked: an "Ask | Leans to" table of the questions that decide, a comparison of the options (gains, pays, pick when), a "problem → fix" table.
5. **Cut** every line the reader would not miss (**Useful only** below), **check**, then **reply:** the bottom line, the 3 terms that matter most, the path of the note.
6. **Review** a module (2+ notes): 2 `reviewer`s in parallel, one for wrong facts, repeats across notes and cuts, one for facts against the books in `Books` with pages to link; apply what holds, then **check**.

**Same topic again:** edit in place and set `updated`.

## How a study note teaches
- **Dual coding:** every section has a diagram, table or steps whose labels match the text.
- **Low load:** one idea per section, at most 2 levels (seen, folded); depth lives in folded callouts.
- **Examples:** only where a table or command alone does not make the point.
- **Useful only:** every line is something the reader will do, say or be asked. Cut a point said twice, links forced to unrelated topics, an example or trade-off that says nothing, options few teams use, history and trivia.
- **Industry terms:** the exact words of meetings, job ads and interviews, each explained once in plain words. Status words (`standard`, `common`, `growing`, `niche`, `legacy`) only in an approach table, with a year.
- **Subject only:** what interviews ask is covered as content (a comparison table, a command), never as a quiz; nothing on how or when to study (no re-test schedules, no study methods).
