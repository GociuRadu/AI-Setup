# Note format

`node <skill dir>/scripts/vault.mjs check` enforces most of this. Behaviour measured in Obsidian 1.15.

## Every note
- English, short and plain. A note's name is short and title style, unique in the vault, without `: / \ # ^ [ ] |`; `aliases` hold abbreviations.
- Properties `created` and `updated` are `YYYY-MM-DD`; `type` is `topic`, `map`, `book` or `video` where the note has one. A note made from `Templates` drops the `home-folder`, `home-label`, `home-icon` and `home-order` settings.
- Links: `[[Name]]` to notes that exist; in a table a label needs `\|`: `[[NFR\|quality]]`. A page of a book in `Books`: `[[file.pdf#page=12|p. 12]]`, only after reading that page. PDFs are not synced, so a link to one missing on this device stays as it is. A video links to the second: `https://www.youtube.com/watch?v=ID&t=90s`.
- Callouts: `abstract` bottom line, `example` worked case, `warning` mistake, `quote` how to say it, `info` depth. Fold with `-`. No HTML.

## Study notes (`type: topic`, in `Learn`)

### One note per topic
- `Learn/<Topic>.md` holds the whole topic, diagrams included: no concept notes, no loose picture files (an SVG from **Diagrams** lives in `Files`).
- Generic examples only: no names of the user's projects, repos, branches, tickets, systems or people. Use `feat/login`, `PROJ-123`, "a web app".
- Links go to other topics and to the `Learning map`; say the relation next to the link: `[[Architecture]]: sets the parts a repo ships`. Properties `previous` and `next` are quoted, `"[[Name]]"`, and repeated as a link in the text, because the properties panel is hidden while reading.
- A canvas for the topic is `Learn/<Topic>.canvas`, linked from the note and from `Learning map`.

### Scanning
- At most 1500 visible words (folded callouts and code do not count). Paragraphs: at most 2 sentences, 50 words.
- First block is `> [!abstract]`, at most 40 words. No `#` heading: the file name is the title; Obsidian's outline is the contents list.
- Headings are numbered in reading order and state the point in the first words ("1. A change moves through 3 areas"), never "Overview".
- Section order: the skeleton in [topic.md](topic.md). No questions section and no sources section: `check` flags `[!question]` callouts and footnotes.
- Commands go inside the steps or table rows that use them, not repeated in a separate block.
- Built to scan, not to read: bullets and table cells of one line; no paragraph that repeats a table or diagram, no asides ("in meetings", "users feel"); a chain of up to 4 steps is a `flowchart LR`, which takes less space.
- Code is in the user's stack (`AI/memory.md` of the vault names it), shows the real use case, and is short enough to read at a glance.

### Diagrams
- At least 2 Mermaid diagrams, one idea each; a Mermaid diagram is the note's picture. Pick by the question: steps or a decision `flowchart TD`; who calls whom `sequenceDiagram`; states `stateDiagram-v2`; data `erDiagram`; branches over time `gitGraph`; 2 axes `quadrantChart`; time `timeline`; parts of one thing `mindmap`.
- At most 10 nodes, and `flowchart LR` only up to 4: wider ones are unreadable on a phone. Short labels; `<br>` is allowed inside a label.
- A diagram shows one real case with its values on the labels, so it reads without the text: `POST /votes` → `200 OK`, `42 % 4 = 2`, `2 s` before and `4 ms` after an index, `429`. A before/after pair is 2 subgraphs side by side.
- A subgraph is a card: its title, then a tagline of 3 to 6 words, `"load balancer<br>shares the requests"`.
- Shapes by role: `[("DB")]` database, `{{"LB"}}` load balancer or router, `["server"]` server or service, `(["queue"])` queue or message, `(("user"))` client.
- Colours only through these outline classes, which read in dark and light mode: `focus` marks the one node or path to notice (and `linkStyle <n> stroke:#f5a524,stroke-width:2px` its arrow), `data` stores, `route` traffic and routing, `fail` errors. Leave the rest uncoloured.
  ```
  classDef focus fill:transparent,stroke:#f5a524,stroke-width:2px
  classDef data fill:transparent,stroke:#2bb3a3
  classDef route fill:transparent,stroke:#9b7bea
  classDef fail fill:transparent,stroke:#e5484d
  ```
- A request flow numbers each arrow (`"3. POST /votes"`) to match a numbered step list under it; the first steps a request really takes (DNS, CDN) are not skipped.
- A diagram the industry names (use case, C4, class, ERD, user flow) is drawn in that notation's usual look, so the reader learns to recognise it: `classDiagram` and `erDiagram` with fields; a use case (stick figure, ovals, system box) or C4 (blue boxes, person shape, grey external system) is a hand-made SVG in `Files`, because Mermaid has no use case diagram and its C4 renders tiny.
- An image the user already has may be embedded (`![[name.svg|480]]`, one sentence under it). An SVG has `width` and `height` set, `viewBox="0 0 W H"` with W at most 520, a `<title>`, text at least 16 px, plain shapes and text only.
