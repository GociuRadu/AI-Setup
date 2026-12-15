# AI setup context

Current state and open work. Keep under ~500 words (`install.test.mjs` fails above 500): 1 short sentence per bullet, link to plans/tasks. Decisions: [memory.md](memory.md).

## Current state

- Updated: 2026-12-15: always.md has a prompt score (N/10 plus the one fix) at the end of every reply to a new request; user's request.
- Git: PRs #20 (v2.1), #21 and #22 (`fewer-approvals`) are merged into `main`.
- Merged at `3c676f3`, CI green (11/11): [fewer approvals](plans/2026-12-09-fewer-approvals.md) (tools ask only for pushes, deletes, discarding Git, local/DEV SQL writes), [review round](plans/2026-12-09-review-round.md) (rules cut, 24 guard and reviewer fixes, visual README) and the `security` helper (on request only); home laptop installed, `--check` exit 0.
- Rules and docs optimization ([plan](plans/2026-12-09-rules-docs-optimization.md)): pass 1 done and installed, uncommitted on `fewer-approvals`; always.md 1,632 -> 1,484 words, memory.md 5,820 characters, cap test and guard quoted-text fixes in, `node --test` 52/52, `--check` exit 0.
- Work laptop: `gitleaks` active via global `core.hooksPath` (`work/.ai/hooks/git`), Copilot + Kiro installed, `.vscode/settings.json` fixed (removed `"/.*/": true` terminal autoApprove), tooling quirks in `work/.ai/tooling.md`.
- Home laptop: Claude Code and Kiro only (`.ai-device.json` `tools: { copilot: false }`).
- CI without `gh`: `https://api.github.com/repos/GociuRadu/AI-Setup/commits/<sha>/check-runs`.
- 2026-12-13: `skills/obsidian/notes.md` Diagrams are card-style (real values on labels, card subgraphs, shapes by role, 4 outline classes), request flows number each arrow, named diagram types use their usual notation (use case and C4 as SVG in `Files`); Scanning got "built to scan" and "code in the user's stack". User's request; tests 52/52, installed, committed on `rules-trim`.

## Open work

| Item | Status | Next action |
|---|---|---|
| Rules and docs optimization | pass 1 done, uncommitted | User commits; run [smoke.md](smoke.md) in a new Kiro chat and in Claude Code (spend limit hit 2026-12-09); then plan step 8 (pass 2) |
| Work laptop | partial | Pull, `node install.mjs`; Copilot smoke from [smoke.md](smoke.md) (push and `git reset --hard` must ask); try `/review security`; trim ~110 old allow rules in `~/.kiro/settings/permissions.yaml` |
| Stop notification removal | waiting for the user (guard protects `~/.claude/settings.json`) | User deletes `hooks.Stop` from `~/.claude/settings.json`, then `~/.claude/hooks/notify.ps1` |
| Branch protection on `main` | open | Add GitHub ruleset on `GociuRadu/AI-Setup` blocking force pushes and deletion |
| Vault notes & Kiro leftovers | open | Fix `Agentic AI Design Patterns` and `Git` (`vault.mjs check`); delete old Kiro account skills `confluence`/`confluence-learn` |
