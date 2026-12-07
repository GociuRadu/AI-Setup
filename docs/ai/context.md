# AI setup context

Current state and open work, under 40 lines. Decisions: [memory.md](memory.md).

## Current state

- Updated: 2026-12-07.
- Git: `main` = `c4dda90` (PR #15), CI green. Branch `ci-linux` (pushed, `cd00c2c`): guard `[` crash fix, PATH-proof secret scan, `install.mjs --check`, CI on Windows + Linux, obsidian study-note rules. Branch `setup-v2` (local, off `ci-linux`): [setup v2 plan](plans/2026-12-07-setup-v2.md): `debate` deleted, one challenger with a rebuttal round in `pplan`, teach-as-you-go rule, researcher on Haiku, vault-wide read blocked instead of asked, temp paths in the guard.
- `node --test`: 45/45 pass on Windows (2026-12-07). `node install.mjs --check`: exit 0 after the install.
- CI results without `gh`: `https://api.github.com/repos/GociuRadu/AI-Setup/commits/<sha>/check-runs` (public repo); failing tests appear as annotations.
- Home laptop: Claude Code and Kiro only (`.ai-device.json` `tools: { copilot: false }`).
- Reports: [setup review](reports/2026-11-26-review-ai-setup.html), [skill and helper evaluation](reports/2026-11-26-analyze-skill-eval.html).

## Open work

| Item | Status | Next action |
|---|---|---|
| Merge `ci-linux` and `setup-v2` | `ci-linux` pushed; `setup-v2` committed locally | `git push -u origin setup-v2`, then a PR `setup-v2` → `main` (it contains `ci-linux`) |
| Setup v2 checks | open | new chat in each tool: `/debate` is gone, `/pplan` says why and the runner-up; review the Haiku researcher after 3 `pplan` research rounds |
| Secret scan | home laptop on (gitleaks 8.30.1, fake token refused, clean commit passed, 2026-11-27); work laptop off | work laptop: `winget install --id Gitleaks.Gitleaks -e`, restart VS Code, `node AI-Setup/install.mjs` |
| Guard redesign | built 2026-11-27, pushed | set GitHub branch protection on `main` (ruleset: block force pushes, restrict deletions) |
| Smoke prompts | Claude Code 4/4, Kiro passes, Copilot partial | Claude Code: run step 5 (browser); Copilot: on the work laptop ([smoke.md](smoke.md)) |
| Work laptop | installed, audited | 1 `git checkout -- setup.json`, delete untracked `mcp/playwright.json`, `git pull`; 2 `npm install -g @playwright/cli`; 3 `node AI-Setup/install.mjs` twice; 4 remove `github.copilot.chat.cli.customAgents.enabled` from `work/.vscode/settings.json`; 5 back up `~/.kiro/settings/permissions.yaml`, drop the ~110 one-off allow rules and the old `work\code` entry; 6 Copilot: `git reset --hard` must ask, also with `<project>/code` opened |
| Kiro account leftovers | open | delete account skills `confluence` and `confluence-learn` in Kiro (not the cache); sign in to Atlassian from Kiro's MCP panel |
| Kiro browser | skill installed | new Kiro chat: "open https://example.com with playwright and quote the title" |
| Remaining checks | open | Copilot vault writes; Copilot skill discovery with `.claude/skills` off; Obsidian Sync of edits made while closed; `/review` vs `/code-review` in Claude Code |
| Vault notes | open | `Agentic AI Design Patterns` and `Git` fail `vault.mjs check` (length, footnotes) |
| Optional CLI | open | `gh`: no skill needs it |
