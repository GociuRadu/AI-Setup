# AI Setup

One source for how **Claude Code**, **GitHub Copilot** (VS Code) and **Kiro** work: the same rules, skills, read-only helper agents and safety guard in all 3 tools. [setup.json](setup.json) lists every part, and `node install.mjs` writes each tool's own format into the work folder.

```mermaid
flowchart LR
  S["setup.json + rules, skills,<br/>agents, hooks, mcp, templates"] -->|node install.mjs| W["work folder"]
  W --> C["Claude Code"]
  W --> G["Copilot"]
  W --> K["Kiro"]
```

Edit this repo, never the generated copies, and rerun the install after every `git pull`.

## Install

Needs Git, Node.js 22 or newer and [gitleaks](https://github.com/gitleaks/gitleaks) (the commit secret scan; without it the install leaves the scan off and says so). Open each tool once on the device first: the install skips a tool it cannot find. No npm packages.

```powershell
winget install --id Gitleaks.Gitleaks -e              # macOS: brew install gitleaks
cd C:\Users\<you>\Desktop\work                       # the folder you open in VS Code and Kiro
git clone https://github.com/GociuRadu/AI-Setup.git
node AI-Setup/install.mjs --vault "C:\path\to\vault"  # first run; later runs need no flags
```

Open the `work` folder (not a project inside it) and start a new chat in each tool. Claude Code asks once to approve the servers in `.mcp.json`; sign in to Atlassian once per tool when asked.

| Flag | Does |
|---|---|
| `--dry-run` | Lists every change without making it |
| `--check` | Same as `--dry-run`, and exits 1 when an installed file differs from the repo (stale copy or hand edit) |
| `--vault <folder>` | The Obsidian vault the `obsidian` skill writes to; saved for later runs |
| `--work <folder>` | Installs into a folder other than the repo's parent |

The install records what it wrote in `work/.ai-device.json` and deletes only those files. Any other file at a path it needs is moved to `work/.ai/backup/` first, and so is each user-level settings file before it changes. A second run changes nothing.

## Skills

Type `/<name>`, or describe the task and the matching skill loads.

| Skill | Use it to |
|---|---|
| `/pplan` | Plan before building or decide between options: design questions with a recommended answer each, research, a challenger's second opinion on costly choices, one plan file |
| `/review` | Review code (Code and Spec separately), find a bug's cause, explain code, or list shortcuts; modes `review`, `bug`, `analyze`, `debt` |
| `/pr` | Write a pull request title and body: Summary, Before/After evidence, merge risk and what was not tested, following the repo's PR template |
| `/data` | Design or review data models, DDL, migrations, loads and Spark notebooks |
| `/obsidian` | Write or edit vault notes, Bases and Canvas files; researched study notes in `Learn` |
| `/confluence-project` | Read or update a project's Confluence page from its link |
| `/handoff` | Update the project's `context.md` and print a short brief for a new chat or agent |
| `/improve` | Turn repeated failures from real sessions into the smallest edit to this setup |

## Helpers

The main agent is the only writer. Helpers are read-only, run in their own context (several in parallel) and return a short report.

| Helper | Model tier | Does |
|---|---|---|
| `tester` | fast (Haiku) | Runs suites, lints and builds; returns counts and the failing lines word for word |
| `researcher` | fast (Haiku) | Searches many files, long logs or the web; returns evidence with paths or URLs |
| `reviewer` | balanced (Sonnet) | Fresh-eyes review of a risky change against its goal |
| `challenger` | deep (Opus) | Second opinion on a costly choice, then one rebuttal round |

The main agent runs on `deep` and built-in agents on `balanced`. Tiers map to each tool's model IDs in `setup.json`.

## Rules

[rules/always.md](rules/always.md) loads in every chat of every tool: replies (answer first, short), understanding (the reason for each choice, real decisions left to you), writing (no filler), honesty (claim only what was read or run), code (smallest complete change), project state, helpers and safety. [rules/sql.md](rules/sql.md) and [rules/python.md](rules/python.md) load only for `.sql` and `.py` files.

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

Outside the work folder the install changes only its own keys:

| File | What the install sets |
|---|---|
| `~/.claude/settings.json` | Auto mode, the guard hook, deny rules, auto memory off; main and built-in agent models while you have not set your own |
| VS Code User `settings.json` | Built-in GitHub MCP server off; with Copilot: hooks on, `.claude/` files ignored, local memory off, never-auto-approve rules |
| `~/.gitconfig` | `core.hooksPath`, only while it is unset or already ours and gitleaks is found |
| `~/.kiro/settings/permissions.yaml` | Deny rules for secrets, `personal/`, encrypted notes and hard stops |

## Configure

Everything is in [setup.json](setup.json); rerun `node install.mjs` after a change.

```json
{ "skills": { "confluence-project": false, "data": ["copilot"] } }
```

- `true` installs a part for all 3 tools, `false` removes it, and a list such as `["kiro"]` installs it only there. This works for skills, helpers (`on`) and MCP servers.
- Claude Code and Copilot share `.mcp.json`, so a server on for one is seen by both.
- One device without a tool: add `"tools": { "copilot": false }` to `work/.ai-device.json`.
- A per-device model for one helper: see the `$comment` in `setup.json`.
- The `off` block turns off built-in memories, agents, skills and MCP servers that duplicate this setup. Review it after vendor updates.

## Safety

| Layer | What it does |
|---|---|
| Guard ([hooks/guard.mjs](hooks/guard.mjs)) | Runs before every tool call in all 3 tools. **Blocks** hard stops: SQL writes on a server that is not local or DEV, PRODUCTION, force-push, secret files, `personal/`, encrypted notes, skipping Git hooks, edits to installed guard files, and what only you run (publishing, loaders, cloud CLIs, `gh` merges, releases). **Asks** before what publishes or cannot be undone: `git push`, branch deletes, deletes outside the temp folder, Git that loses uncommitted work, SQL writes on local or DEV, MCP deletes and sends. In Copilot's terminal and in Kiro, an ask the tool's own rules do not cover is blocked. A guard failure blocks |
| Secret scan ([hooks/git/hook.sh](hooks/git/hook.sh)) | Refuses a commit whose staged changes hold a secret (gitleaks) in every repo on the device, then runs the repo's own hook. CI scans the whole history again |
| Tool settings | Everything runs without a prompt except the guard's asks: Claude Code auto mode and deny rules; Copilot approve-all terminal rule plus `false` (ask) rules; Kiro allow rules plus shell `ask` and deny rules |
| Rules | Databases read-only except approved writes on local or DEV, with expected rows and a rollback; elsewhere every write is a draft |
| GitHub | A ruleset on `main` blocking force pushes and deletion, set once on github.com |

The guard catches accidents; it is not a sandbox. It reads command text and file paths, so code that opens its own database connection is not seen. The full list of checks is the code and [hooks/guard.test.mjs](hooks/guard.test.mjs).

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

- Repo rules (new skill, new guard check): [AGENTS.md](AGENTS.md).
- State and decisions: [docs/ai/context.md](docs/ai/context.md), [docs/ai/memory.md](docs/ai/memory.md); current design: [docs/ai/plans/2026-12-07-setup-v2.md](docs/ai/plans/2026-12-07-setup-v2.md); per-tool smoke test: [docs/ai/smoke.md](docs/ai/smoke.md).
- CI ([.github/workflows/test.yml](.github/workflows/test.yml)) runs `node --test` on Windows and Linux and a gitleaks scan on every push and pull request.

## Credits

- Reply rules adapt [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) (MIT).
- Design questioning, PR body shape, two-axis review and handoff rules adapt [mattpocock/skills](https://github.com/mattpocock/skills), read 2026-12-08.
- Writing rules draw on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [hardikpandya/stop-slop](https://github.com/hardikpandya/stop-slop); understanding rules on Anthropic's [AI assistance and coding skills](https://www.anthropic.com/research/AI-assistance-coding-skills) study and Claude Code's Learning output style.
- Code rules follow [Ponytail](https://github.com/DietrichGebert/ponytail) (MIT).
- `skills/obsidian/bases*.md` and `canvas*.md`: [kepano/obsidian-skills](https://github.com/kepano/obsidian-skills) `9c9560a` (MIT, Copyright (c) 2026 Steph Ango).
- The Review column in the `memory.md` template adapts [chief-of-staff](https://github.com/alirezarezvani/claude-skills/tree/main/c-level-advisor/skills/chief-of-staff) (MIT).
