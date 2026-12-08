# AI Setup

One repo that sets up **Claude Code**, **GitHub Copilot** (VS Code) and **Kiro** to work the same way: the same rules, skills, helper agents and safety guard, installed by one script from one list.

```mermaid
flowchart LR
  S["setup.json<br/>+ rules, skills, agents,<br/>hooks, mcp"] -->|node install.mjs| W["work folder"]
  W --> C["Claude Code"]
  W --> G["Copilot"]
  W --> K["Kiro"]
```

Edit this repo, never the generated files, and rerun the install after every `git pull`. [setup.json](setup.json) names every part; set one to `false` and the next run removes it. A guard runs before every tool call in all 3 tools: hard stops are blocked, and only a few rare actions that cannot be undone ask first.

## Contents

[Quick start](#quick-start) · [How you work with it](#how-you-work-with-it) · [What you get](#what-you-get) · [Where files go](#where-files-go) · [Configure](#configure) · [Safety](#safety) · [Projects](#projects) · [Maintain](#maintain) · [Credits](#credits)

## Quick start

Needs Git, Node.js 22 or newer, [gitleaks](https://github.com/gitleaks/gitleaks) (the secret scan; without it the install leaves the scan off and says so), and each tool opened once on the device: the install skips a tool it cannot find, so check the `tools:` line it prints. The install itself uses no npm packages.

```powershell
winget install --id Gitleaks.Gitleaks -e              # macOS: brew install gitleaks; then open a new terminal
cd C:\Users\<you>\Desktop\work                       # the folder you open in VS Code and Kiro
git clone https://github.com/GociuRadu/AI-Setup.git
node AI-Setup/install.mjs --vault "C:\path\to\vault"  # first run; later runs need no flags
```

Then open the `work` folder (not a project inside it) and start a new chat in each tool. Claude Code asks once to approve the servers in `.mcp.json`; sign in to Atlassian once per tool when it asks (Kiro: its MCP panel).

| Flag | Does |
|---|---|
| `--dry-run` | Lists every change without making it |
| `--check` | The same, and exits with code 1 when anything installed differs from the repo (a stale copy or a hand edit) |
| `--vault <folder>` | The Obsidian vault the `obsidian` skill writes to (an existing vault with its `.obsidian` folder, outside the work folder; else it is left out with a warning); saved for later runs |
| `--work <folder>` | Installs into another folder than the repo's parent |

The install skips tools the device lacks, deletes only files it wrote itself (listed in `work/.ai-device.json`), and moves any other file at a path it needs to `work/.ai/backup/`. A second run changes nothing.

## How you work with it

| You want to | Say | What happens |
|---|---|---|
| Decide something or research a question | "help me decide…", "research…", `/pplan` | Questions in plain words with a recommended answer each, `researcher`s in parallel, then options and one recommendation; the plan file records the decision |
| A second opinion | "second opinion", "debate", or any costly choice in `/pplan` | One `challenger`, one rebuttal round; what stays disputed comes to you with both sides |
| Build | describe the task; `/pplan` first for 3+ files or a schema | Smallest complete change, a focused test, `tester` for long runs, `reviewer` on risky changes |
| Understand everything it does | nothing: always on ([rules/always.md](rules/always.md)) | In plans, decisions, discussions and code: why for each choice and the main alternative; real decisions come to you as 2-3 options with a pick; what to check to trust a result; one **Learn:** line after a decision or task |
| Find a bug or review code | "why does X…", "review this", `/review` | Reproduce first, prove the cause, then fix with a test |
| Continue in a new chat | `/handoff` | `context.md` is updated and you get a short brief to paste |

## What you get

### Skills

Type `/<name>`, or describe the task and the matching skill starts.

| Skill | Use it to |
|---|---|
| `/pplan` | Plan before building, decide between options or research a question: asks independent frontier questions with options and picks, researches options, gets a challenger's second opinion on costly choices, writes one plan file |
| `/review` | Review a change (Code and Spec/Goal separately), find a bug's cause, explain code, or list shortcuts (`review`, `bug`, `analyze`, `debt`) |
| `/pr` | Draft a scannable pull request title and body (visual Summary, Before/After Evidence, Merge Danger door + blast radius) respecting repo templates |
| `/data` | Design or review data models, DDL, migrations, loads and Spark notebooks |
| `/obsidian` | Write or edit vault notes, bases and canvases; researched study notes in `Learn` |
| `/confluence-project` | Read or update a project's Confluence page |
| `/handoff` | Update `context.md` and print a short brief for a new chat |
| `/improve` | Turn repeated failures into the smallest change to this setup |

### Helpers

The main agent is the only one that writes. Helpers are read-only and run in their own context, several in parallel; they return a short report.

| Helper | Does |
|---|---|
| `tester` | Runs suites, lints and builds; returns counts and the failing lines word for word |
| `researcher` | Searches many files, long logs or the web; returns evidence with paths or URLs |
| `reviewer` | Fresh-eyes review of a risky change against its goal |
| `challenger` | Second opinion on a costly choice, then one rebuttal round with the main agent |

Model tiers ([setup.json](setup.json)): `tester` and `researcher` on `fast` (Haiku), `reviewer` on `balanced` (Sonnet), `challenger` and the main agent on `deep` (Opus).

### Always-on rules

[rules/always.md](rules/always.md), loaded in every chat: replies (answer first, short, "what" gets results and "how" gets mechanics), understanding (why, options, you decide), writing (no AI filler phrases or shapes), honesty (claim only what was read or run), code (smallest complete change), project state, helpers and safety. SQL and Python rules load only for `.sql` and `.py` files.

## Where files go

| Part | Source | Claude Code | Copilot | Kiro |
|---|---|---|---|---|
| Always-on rules | `rules/always.md` | `CLAUDE.md` → `AGENTS.md` | `AGENTS.md` | `AGENTS.md` |
| SQL, Python rules | `rules/sql.md`, `python.md` | `.claude/rules/` | `.github/instructions/` | `.kiro/steering/` |
| Skills | `skills/<name>/` | `.claude/skills/` | `.github/skills/` | `.kiro/skills/` |
| Helpers | `agents/<name>.md` | `.claude/agents/` | `.github/agents/` | `.kiro/agents/` |
| Guard | `hooks/` | `~/.claude/settings.json` | `~/.copilot/hooks/guard.json` | `.kiro/hooks/guard.json` |
| MCP | `mcp/atlassian.json` | `.mcp.json` | `.mcp.json` | `.kiro/settings/mcp.json` |
| Secret scan | `hooks/git/hook.sh` | Git itself: global `core.hooksPath` → `work/.ai/hooks/git/` | same | same |

All paths except `~/` are inside the work folder; the guard and the project templates are copied to `work/.ai/`, and `work/.ignore` keeps `AI-Setup/` out of file searches. Outside it, the install writes the Copilot guard file (`~/.copilot/hooks/guard.json`, its own), removes our MCP servers from `~/.kiro/settings/mcp.json` and keeps Kiro's per-workspace `permissions.yaml` valid; in 4 more files it changes only its own keys:

| File | Keys |
|---|---|
| `~/.claude/settings.json` | auto mode, the guard hook, deny rules, auto memory off, no Concise output style; the main model (`main` in `setup.json`) and the model of built-in agents (`CLAUDE_CODE_SUBAGENT_MODEL`, `builtins`), each only while you have not set your own |
| VS Code User `settings.json` | every device with VS Code: its built-in GitHub MCP server off (on by default in the Agents window). With Copilot: hooks on, Copilot ignores `.claude/` files and hooks, local memory off, never-auto-approve rules |
| `~/.gitconfig` | `core.hooksPath`, only while it is unset or ours and gitleaks is found |
| `~/.kiro/settings/permissions.yaml` | deny rules for secrets, `personal/`, encrypted notes and hard stops |

## Configure

Everything is in [setup.json](setup.json). After a change, rerun `node install.mjs`.

```json
{
  "skills": { "confluence-project": false, "data": ["copilot"] }
}
```

`false` removes a part, `true` installs it for all 3 tools, and a list such as `["kiro"]` installs it only there; this works for skills, helpers (`on`) and MCP servers. Claude Code and Copilot share `.mcp.json`, so an MCP server on for one is seen by both; a server of ours that is off for a file is removed from it on every run, even if you add it there by hand.

- **Models:** each helper names a tier; `models` maps the tier to a model ID per tool. A per-device model for one helper: see the `$comment` in `setup.json`.
- **One device without a tool:** add `"tools": { "copilot": false }` to `work/.ai-device.json`; the next run removes that tool's files there only.
- **Built-ins turned off:** the `off` list in `setup.json` (built-in memories, agents, skills and MCP servers that duplicate ours). Kiro's memory is off by default; Copilot's cloud memory is a GitHub account setting. Review the list after vendor updates.

## Safety

| Layer | What it does |
|---|---|
| Guard ([hooks/guard.mjs](hooks/guard.mjs)), all 3 tools | **Blocks** hard stops (SQL writes, PRODUCTION, force-push, secret files, `personal/`, encrypted notes, skipping Git hooks, writes to installed hook/guard files), what you run yourself (publishing, loaders, cloud CLIs, `gh` merges and releases) and a read of the whole vault (the agent retries on one folder). **Asks** only before rare actions that cannot be undone (Git that loses uncommitted work, deletes outside the workspace, the vault's `Personal/`, MCP deletes and sends); Kiro blocks those too, because its allow rules can approve an ask unseen. A failure blocks. It catches accidents; it is not a sandbox. The full list is the code and its tests |
| GitHub | Branch protection on `main` (a ruleset: block force pushes and deletion), set once per repo on github.com, so a push cannot rewrite or remove it whatever the guard misses |
| Secret scan ([hooks/git/hook.sh](hooks/git/hook.sh)), every repo on the device | Refuses a commit whose staged changes hold a secret (gitleaks), then runs the repo's own hook; the guard blocks agents from skipping it (`--no-verify`, `commit -n`, `core.hooksPath`). A repo with its own `core.hooksPath` (husky, lefthook) runs only its own hooks, and `pre-commit install` (pre-commit.com) refuses while the global one is set. CI scans the whole history again |
| Tool settings | Claude Code auto mode and deny rules; Copilot never-auto-approve rules (Copilot runs a call when a hook times out); Kiro deny rules |
| Rules | The safety section of [rules/always.md](rules/always.md): databases are read-only, every write is a draft with a rollback |

Known limit: the guard reads the command text and file paths, so code that opens its own database connection is not seen.

## Projects

Each project lives in `work/<project>/`, with its Git repo in `<project>/code/` and the AI's notes in `<project>/docs/ai/`:

| File | Holds |
|---|---|
| `project.md` | Stack, commands, DEV and PRODUCTION names; written once |
| `context.md` | Current state and open work (~500-word cap), kept up to date by the AI |
| `memory.md` | Thin index of project-wide decisions and recurring bugs (~1.5k-token cap); deep playbooks in `memory/<topic>.md`, superseded rows in `memory-archive.md` |
| `plans/`, `reports/` | Plans from `/pplan`, reports from `/review` |

Missing files are created from [templates/](templates/) (`common`, plus `app` or `data-eng`).

## Maintain

```powershell
node --test           # tests: install, guard, vault checker, report builder
node install.mjs      # apply the change, then start a new chat in each tool
```

- **Rules for changing this repo** (new skill, new guard check): [AGENTS.md](AGENTS.md).
- **Decisions and state:** [docs/ai/memory.md](docs/ai/memory.md), [docs/ai/context.md](docs/ai/context.md); the latest design: [docs/ai/plans/2026-12-07-setup-v2.md](docs/ai/plans/2026-12-07-setup-v2.md); smoke test per tool: [docs/ai/smoke.md](docs/ai/smoke.md).

CI runs `node --test` on Windows and Linux (Node 24) and a gitleaks secret scan on every push ([.github/workflows/test.yml](.github/workflows/test.yml)).

## Credits

- The reply rules in `rules/always.md` adapt [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) (MIT): next action first, numbered steps, state each turn, lists of 5 at most.
- Frontier grilling, PR body shape (Summary/Evidence/Merge Danger), two-axis review, handoff staleness and `writing-for-agents` pruning rules adapt [mattpocock/skills](https://github.com/mattpocock/skills), read 2026-12-08.
- The Writing rules draw on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop); the Understanding rules on Anthropic's [AI assistance and coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) study (2026) and Claude Code's Learning output style.
- Code rules follow [Ponytail](https://github.com/DietrichGebert/ponytail) (MIT).
- `skills/obsidian/bases*.md` and `canvas*.md`: [kepano/obsidian-skills](https://github.com/kepano/obsidian-skills) `9c9560a` (MIT, Copyright (c) 2026 Steph Ango).
- The decision Review column in the `memory.md` template is adapted from [chief-of-staff](https://github.com/alirezarezvani/claude-skills/tree/main/c-level-advisor/skills/chief-of-staff) (MIT).
