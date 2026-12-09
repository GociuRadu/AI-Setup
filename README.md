# AI Setup

> [!NOTE]
> One source for how **Claude Code**, **GitHub Copilot** (VS Code) and **Kiro** work: the same rules, skills, read-only helper agents and safety guard in all 3 tools. Edit this repo, run `node install.mjs`, and each tool gets its own format in the work folder.

```mermaid
flowchart LR
  S["setup.json + rules, skills,<br/>agents, hooks, mcp, templates"] -->|node install.mjs| W["work folder"]
  W --> C["Claude Code"]
  W --> G["Copilot"]
  W --> K["Kiro"]
```

[setup.json](setup.json) lists every part. Never edit the generated copies; rerun the install after every `git pull`.

## Install

> [!NOTE]
> Needs Git, Node.js 22 or newer and [gitleaks](https://github.com/gitleaks/gitleaks). No npm packages. Open each tool once on the device first: the install skips a tool it cannot find.

```mermaid
flowchart LR
  A["Install gitleaks"] --> B["Clone into work/"] --> C["node install.mjs --vault ..."] --> D["Open work/ in each tool"] --> E["New chat, sign in to Atlassian once"]
```

```powershell
winget install --id Gitleaks.Gitleaks -e              # macOS: brew install gitleaks
cd C:\Users\<you>\Desktop\work                       # the folder you open in VS Code and Kiro
git clone https://github.com/GociuRadu/AI-Setup.git
node AI-Setup/install.mjs --vault "C:\path\to\vault"  # first run; later runs need no flags
```

Open the `work` folder (not a project inside it). Claude Code asks once to approve the servers in `.mcp.json`. Without gitleaks the install leaves the commit secret scan off and says so.

<details>
<summary>Flags, and what the install keeps safe</summary>

| Flag | Does |
|---|---|
| `--dry-run` | Lists every change without making it |
| `--check` | Same as `--dry-run`, and exits 1 when an installed file differs from the repo (stale copy or hand edit) |
| `--vault <folder>` | The Obsidian vault the `obsidian` skill writes to; saved for later runs |
| `--work <folder>` | Installs into a folder other than the repo's parent |

The install records what it wrote in `work/.ai-device.json` and deletes only those files. Any other file at a path it needs is moved to `work/.ai/backup/` first, and so is each user-level settings file before it changes. A second run changes nothing.

</details>

## Skills

Type `/<name>`, or describe the task and the matching skill loads.

| Skill | Use it to |
|---|---|
| `/pplan` | Plan before building or decide between options: design questions with a recommended answer each, research, a challenger's second opinion on costly choices, one plan file |
| `/review` | Review code (Code and Spec separately), a security review with `/review security`, find a bug's cause, explain code, or list shortcuts; modes `review`, `bug`, `analyze`, `debt`. A `fix first` review leaves an open-review file in `docs/ai/reports/` that the next review checks off |
| `/pr` | Write a pull request title and body: Summary, Before/After evidence, merge risk and what was not tested, following the repo's PR template |
| `/data` | Design or review data models, DDL, migrations, loads and Spark notebooks |
| `/obsidian` | Write or edit vault notes, Bases and Canvas files; researched study notes in `Learn` |
| `/confluence-project` | Read or update a project's Confluence page from its link |
| `/handoff` | Update the project's `context.md` and print a short brief for a new chat or agent |
| `/improve` | Turn repeated failures from real sessions into the smallest edit to this setup |

## Helpers

> [!NOTE]
> The main agent is the only writer. Helpers are read-only, run in their own context (several in parallel) and return a short report. `security` runs only when you ask for it.

| Helper | Model tier | Does |
|---|---|---|
| `tester` | fast (Haiku) | Runs suites, lints and builds; returns counts and the failing lines word for word |
| `researcher` | fast (Haiku) | Searches many files, long logs or the web; returns evidence with paths or URLs |
| `reviewer` | balanced (Sonnet) | Fresh-eyes review of a risky change against its goal |
| `security` | deep (Opus) | Security review of a change for FastAPI, Python, PostgreSQL, Azure SQL and Spark: only exploitable holes, each with an exploit scenario |
| `challenger` | deep (Opus) | Second opinion on a costly choice, then one rebuttal round |

The main agent runs on `deep` and built-in agents on `balanced`. Tiers map to each tool's model IDs in `setup.json`.

## Rules

| File | Loads | Covers |
|---|---|---|
| [rules/always.md](rules/always.md) | every chat, every tool | replies (answer first, short), understanding (the reason for each choice, real decisions left to you), writing (no filler), honesty (claim only what was read or run), code (smallest complete change), project state, helpers, safety |
| [rules/sql.md](rules/sql.md) | `.sql` files only | DDL placement, T-SQL style, bounded reads, data repair as a draft |
| [rules/python.md](rules/python.md) | `.py` files only | interpreter detection, large Excel reads, business keys as strings, side-effect-free tests |

## Where files go

| Part | Source | Claude Code | Copilot | Kiro |
|---|---|---|---|---|
| Always-on rules | `rules/always.md` | `CLAUDE.md` → `AGENTS.md` | `AGENTS.md` | `AGENTS.md` |
| SQL, Python rules | `rules/sql.md`, `rules/python.md` | `.claude/rules/` | `.github/instructions/` | `.kiro/steering/` |
| Skills | `skills/<name>/` | `.claude/skills/` | `.github/skills/` | `.kiro/skills/` |
| Helpers | `agents/<name>.md` | `.claude/agents/` | `.github/agents/` | `.kiro/agents/` |
| Guard | `hooks/` | `~/.claude/settings.json` | `~/.copilot/hooks/guard.json` | `.kiro/hooks/guard.json` |
| MCP | `mcp/atlassian.json` | `.mcp.json` | `.mcp.json` | `.kiro/settings/mcp.json` |
| Secret scan | `hooks/git/hook.sh` | global `core.hooksPath` → `work/.ai/hooks/git/` | same | same |

Paths without `~/` are inside the work folder. The guard and project templates are copied to `work/.ai/`, and `work/.ignore` keeps `AI-Setup/` out of file searches.

<details>
<summary>Files outside the work folder (the install changes only its own keys)</summary>

| File | What the install sets |
|---|---|
| `~/.claude/settings.json` | Auto mode, the guard hook, deny rules, auto memory off; main and built-in agent models while you have not set your own |
| VS Code User `settings.json` | Built-in GitHub MCP server off; with Copilot: hooks on, `.claude/` files ignored, local memory off, never-auto-approve rules |
| `~/.gitconfig` | `core.hooksPath`, only while it is unset or already ours and gitleaks is found |
| `~/.kiro/settings/permissions.yaml` | Deny rules for secrets, `personal/`, encrypted notes and hard stops |

</details>

## Configure

Everything is in [setup.json](setup.json); rerun `node install.mjs` after a change.

```json
{ "skills": { "confluence-project": false, "data": ["copilot"] } }
```

| A part (skill, helper `on`, MCP server) set to | Means |
|---|---|
| true | installed for all 3 tools |
| false | removed |
| a list such as ["kiro"] | installed only in the tools listed |

<details>
<summary>Per-device settings and built-in parts</summary>

- Claude Code and Copilot share `.mcp.json`, so a server on for one is seen by both.
- One device without a tool: add `"tools": { "copilot": false }` to `work/.ai-device.json`.
- A per-device model for one helper: see the `$comment` in `setup.json`.
- The `off` block turns off built-in memories, agents, skills and MCP servers that duplicate this setup. Review it after vendor updates.

</details>

## Safety

> [!NOTE]
> Everything runs without a prompt except what publishes or cannot be undone. A guard runs before every tool call in all 3 tools; a guard failure blocks the call.

```mermaid
flowchart LR
  T["Tool call"] --> G{"Guard"}
  G -->|"hard stop or user-only"| D["Blocked: you run it"]
  G -->|"publishes or cannot be undone"| A["Asks you"]
  G -->|"anything else"| R["Runs"]
  A -->|"Copilot terminal or Kiro, no native ask rule"| D
```

| Guard decision | Examples |
|---|---|
| **Blocks** | SQL writes on a server that is not local or DEV, PRODUCTION, force-push, secret files, `personal/`, encrypted notes, skipping Git hooks, edits to installed guard files, and what only you run (publishing, loaders, cloud CLIs, `gh` merges, releases) |
| **Asks** | `git push`, branch deletes, deletes outside the temp folder, Git that loses uncommitted work, SQL writes on local or DEV, text piped into a shell, MCP deletes and sends |
| Runs | everything else, HTTP calls included |

<details>
<summary>All safety layers</summary>

| Layer | What it does |
|---|---|
| Guard ([hooks/guard.mjs](hooks/guard.mjs)) | The decisions above. In Copilot's terminal and in Kiro, an ask the tool's own rules do not cover is blocked |
| Secret scan ([hooks/git/hook.sh](hooks/git/hook.sh)) | Refuses a commit whose staged changes hold a secret (gitleaks) in every repo on the device, then runs the repo's own hook. CI scans the whole history again |
| Tool settings | Claude Code auto mode and deny rules; Copilot approve-all terminal rule plus `false` (ask) rules; Kiro allow rules plus shell `ask` and deny rules |
| Rules | Databases read-only except approved writes on local or DEV, with expected rows and a rollback; elsewhere every write is a draft |
| GitHub | A ruleset on `main` blocking force pushes and deletion, set once on github.com |

The guard catches accidents; it is not a sandbox. It reads command text and file paths, so code that opens its own database connection is not seen. The full list of checks is the code and [hooks/guard.test.mjs](hooks/guard.test.mjs).

</details>

## Projects

Each project lives in `work/<project>/`: the Git repo in `code/`, the AI's notes in `docs/ai/`.

| File | Holds |
|---|---|
| `project.md` | Stack, commands, DEV and PRODUCTION names; written once |
| `context.md` | Current state and open work, kept current by the AI |
| `memory.md` | Decisions and recurring bugs; replaced rows move to `memory-archive.md` |
| `plans/`, `reports/` | Plans from `/pplan`, reports from `/review` |

Missing files come from [templates/](templates/): `common`, plus `app` or `data-eng` (the latter with a local Docker SQL Server and Spark test runner).

## Change this repo

```powershell
node --test           # install, guard, vault checker and report builder tests
node install.mjs      # apply, then start a new chat in each tool
```

<details>
<summary>Repo rules, state and CI</summary>

- Repo rules (new skill, new guard check): [AGENTS.md](AGENTS.md).
- State and decisions: [docs/ai/context.md](docs/ai/context.md), [docs/ai/memory.md](docs/ai/memory.md); current design: [docs/ai/plans/2026-12-07-setup-v2.md](docs/ai/plans/2026-12-07-setup-v2.md); per-tool smoke test: [docs/ai/smoke.md](docs/ai/smoke.md).
- CI ([.github/workflows/test.yml](.github/workflows/test.yml)) runs `node --test` on Windows and Linux and a gitleaks scan on every push and pull request.

</details>

<details>
<summary>Credits</summary>

- Reply rules adapt [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) (MIT).
- Design questioning, PR body shape, two-axis review and handoff rules adapt [mattpocock/skills](https://github.com/mattpocock/skills), read 2026-12-08.
- Writing rules draw on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop); understanding rules on Anthropic's [AI assistance and coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) study and Claude Code's Learning output style.
- The `security` helper adapts the categories, exclusions and confidence bar of [anthropics/claude-code-security-review](https://github.com/anthropics/claude-code-security-review) (MIT); its own guesses before the summary, the open-review file and the "needs your decision" verdict adapt [EricTechPro/super-board](https://github.com/EricTechPro/super-board) `super-review` and [zazencodes software factory](https://github.com/zazencodes/zazencodes-season-3/tree/main/src/software-factory-claude-code-v2) reviewers and approver, read 2026-12-09.
- Code rules follow [Ponytail](https://github.com/DietrichGebert/ponytail) (MIT).
- `skills/obsidian/bases*.md` and `canvas*.md`: [kepano/obsidian-skills](https://github.com/kepano/obsidian-skills) `9c9560a` (MIT, Copyright (c) 2026 Steph Ango).
- The Review column in the `memory.md` template adapts [chief-of-staff](https://github.com/alirezarezvani/claude-skills/tree/main/c-level-advisor/skills/chief-of-staff) (MIT).

</details>
