# AI setup memory

Thin index of active decisions and non-obvious bugs (under ~1.5k tokens, counted as characters / 4). Superseded, settled and change-log rows live in [memory-archive.md](memory-archive.md); `install.test.mjs` fails at 6,000 characters.

## Topics

| Topic | File | When to read |
|---|---|---|
| Superseded, initial-build and change-log decisions + resolved 2026-11 bugs | [memory-archive.md](memory-archive.md) | Checking why an old approach was dropped or how early guard bugs were fixed |
| Setup v2 design record | [plans/2026-12-07-setup-v2.md](plans/2026-12-07-setup-v2.md) | Reviewing v2 hooks, debate removal, and learning trade-offs |
| Smoke test prompts per tool | [smoke.md](smoke.md) | Running post-install checks in Claude Code, Copilot or Kiro |

## Decisions

| Date | Decision | Why | Review |
|---|---|---|---|
| 2026-12-09 | New `security` helper (Opus high, FastAPI/PostgreSQL/Azure SQL/Spark checklist, 80% confidence bar) runs only when the user asks; `reviewer` and `challenger` stay on agent judgment; open review findings live in `<project>/docs/ai/reports/open-review-*.md`, shared by all tools and `/handoff`; nothing above Opus high | User: security review is the expensive extra, wanted on demand; one memory place for Claude, Copilot and Kiro. Fixture test: `security` found 4/4 planted holes, `reviewer` told a fixed finding from an open one | Re-check if a bug ships that an automatic review would have caught |
| 2026-12-09 | Fewer approvals: each tool approves everything and asks natively only for `git push`, branch deletes, deletes outside temp, Git that discards work, SQL writes on local/DEV (host `localhost`-like or with a `dev` part; else denied); guard keeps the blocks; Copilot/Kiro loaders block any ask their native rules (`COPILOT_ASK`, `KIRO_ASK` in `guard.mjs`) do not cover | Copilot prompted on every unlisted terminal command and Kiro on its excludes; 30-day Claude logs: 78 asks in 4,817 calls; Copilot approve-all overrides hook asks, explicit `false` wins | Smoke test per tool after install; re-check if VS Code or Kiro change rule precedence |
| 2026-12-07 | Setup v2: `debate` skill deleted; second opinion is 1 `challenger` + 1 rebuttal inside `pplan` step 6, which also covers "decide" and "research" | 1 challenger debating main agent is cheaper than 2 parallel challengers | If a decision fails in a way a second independent view would have caught |
| 2026-12-07 | Hooks stay 1 guard (`hooks/guard.mjs`); vault-wide reads blocked (agent retries on 1 folder); `$env:TEMP`/`%TEMP%`/`%TMP%` resolve to temp folder | Vault-wide read was the top noisy prompt (~27x/10 sessions); Copilot native rules only ask, Kiro docs disagree | If an agent bypasses the guard or needs a whole-vault search |
| 2026-11-27 | Secret scan at commit: `hooks/git/hook.sh` in `work/.ai/hooks/git/` via global `core.hooksPath` (chains repo's `.git/hooks/<name>`); guard blocks `--no-verify`, `commit -n`, `core.hooksPath`; `gitleaks` installed by user | Covers every repo automatically; repos with own `core.hooksPath` (husky/lefthook) skip it | Check macOS if added |
| 2026-11-27 | Copilot guard lives at `~/.copilot/hooks/guard.json` (full path) so opening a subfolder still runs it; VS Code built-in GitHub MCP turned off on every device; Kiro runs helpers as `agent://<name>` | VS Code 1.148 reads `~/.copilot/hooks`; workspace `.github/hooks` misses subfolder opens | Confirm `~/.copilot/hooks` fires on work laptop smoke test |
| 2026-11-26 | Ponytail code rules (`github.com/DietrichGebert/ponytail`) live in `rules/always.md`, no plugin. Last compared: **v5.3.3, commit `ebd8654` (2026-11-22)** | Used by `/improve` to check upstream updates; plugin is Claude-only and overlaps `review` | On `/improve` check |
| 2026-11-26 | Harness & models: targets Claude Code (home main), Copilot VS Code (work main), Kiro app (fallback); model tiers (`fast`/`balanced`/`deep`) in `setup.json`; Copilot agent models use display names (`"Claude <Name> 5.5 (copilot)"`); Claude `CLAUDE_CODE_SUBAGENT_MODEL` is fallback only (`_FORCE` overrides); Kiro blocks a hook ask its own ask rules do not cover (exit 2) because Kiro allow rules can silently approve hook asks | Keeps 1 source across 3 tools without capping future models | Review if Kiro goes unused for a month or VS Code/Kiro change hook/model formats |

## Bugs

| Date | Symptom | Cause | Fix / status |
|---|---|---|---|
| 2026-12-09 | Guard took 10 s on a 3000-line heredoc; Copilot runs the call when the hook times out (10 s) | `vaultCommand` called `realpathSync` for every token of every line | `real()` memoized with a missing-folder set, plain words skipped unless the command walks a tree: 0.5-0.9 s; timed test in `guard.test.mjs` |
| 2026-12-08 | Copilot hook `ask` (`git reset --hard`) auto-ran without prompting | Workspace `.vscode/settings.json` had `"chat.tools.terminal.autoApprove": { "/.*/": true }`, which overrides hook `ask` (denies still block) | Removed `"/.*/": true` from `work/.vscode/settings.json` |
| 2026-11-26 | Copilot in VS Code ignored guard blocks and asks | VS Code 1.147 reads PreToolUse decisions from `hookSpecificOutput.permissionDecision`, not only top-level `permissionDecision` | `hooks/copilot/hook.mjs` writes both shapes (tested in `guard.test.mjs`) |
| 2026-11-26 | Kiro denied every tool call ("Policy must contain a rules array") | Removing old rules left bare `rules:` (null) in `~/.kiro/workspace-roots/<hash>/permissions.yaml` | `mergeKiroPermissions` writes `rules: []` when empty (tested in `install.test.mjs`) |
| 2026-11-26 | CI `node --test` failed on `windows-latest` while passing locally | Runner temp folder is 8.3 short name (`RUNNER~1`) vs `install.mjs` long real paths | Normalize via `realpathSync.native` / `realOf` in `install.mjs` and tests |
