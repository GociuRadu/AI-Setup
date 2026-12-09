# AI setup context

Current state and open work. Keep under ~500 words: 1 short sentence per bullet, link to plans/tasks. Decisions: [memory.md](memory.md).

## Current state

- Updated: 2026-12-09.
- Git: `main` is at `b1cf73a` (PR #19); v2.1 and a rewritten README are pushed on `setup-v2`, waiting for a PR merge; `fewer-approvals` builds on it.
- Fewer approvals ([plan](plans/2026-12-09-fewer-approvals.md)): each tool approves everything except pushes, deletes, discarding Git and local/DEV SQL writes; installed on the home laptop, 47/47 tests.
- Checks on the home laptop: `node --test` 46/46 pass, `node install.mjs` applied, `node install.mjs --check` exit 0; helper benchmark kept `tester`/`researcher` Haiku, `reviewer` Sonnet, `challenger` Opus.
- Work laptop: `gitleaks` active via global `core.hooksPath` (`work/.ai/hooks/git`), Copilot + Kiro installed, `.vscode/settings.json` fixed (removed `"/.*/": true` terminal autoApprove), Copilot `/memories/` deduplicated and tooling quirks in `work/.ai/tooling.md`.
- Home laptop: Claude Code and Kiro only (`.ai-device.json` `tools: { copilot: false }`).
- CI without `gh`: `https://api.github.com/repos/GociuRadu/AI-Setup/commits/<sha>/check-runs`.

## Open work

| Item | Status | Next action |
|---|---|---|
| Fewer approvals | on branch `fewer-approvals`, home laptop installed | Work laptop: pull, `node install.mjs`, smoke test in Copilot (push must prompt) |
| Merge v2.1 | pushed on `setup-v2`, installed on home laptop | Merge the PR, then pull + `node install.mjs` on the work laptop |
| Claude hook schema check | unverified online (Zscaler blocked docs) | On home laptop: check `/hooks` in Claude Code to confirm `args` and `onFailure` fields in `hooks/claude/settings.json` |
| Work laptop remaining items | partial | Trim ~110 old allow rules in `~/.kiro/settings/permissions.yaml`; re-test `git reset --hard` ask in a new Copilot chat after `.vscode/settings.json` fix |
| Branch protection on `main` | open | Add GitHub ruleset on `GociuRadu/AI-Setup` blocking force pushes and deletion |
| Vault notes & Kiro leftovers | open | Fix `Agentic AI Design Patterns` and `Git` (`vault.mjs check`); delete old Kiro account skills `confluence`/`confluence-learn` |
