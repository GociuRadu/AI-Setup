# Plan: fewer approval prompts

| Date | Status | Owner |
|---|---|---|
| 2026-12-09 | done on the home laptop; work laptop smoke test open | radug |

**Goal:** every tool call runs without an approval prompt, except pushes, deletes, Git that discards uncommitted work, SQL writes on local or DEV, and MCP tools that delete or send.
**Done when:** `node --test` passes with the new ask rows; `node install.mjs` writes Copilot's allow-all plus ask rules and Kiro's allow-all plus ask rules; the smoke test shows a prompt for `git push` in each tool.

## Context

- Claude Code session logs, last 30 days: 4,817 tool calls, 78 would ask under the new rules (45 pushes, 30 deletes).
- Copilot prompts on terminal commands it has no rule for; a `"/.*/": true` rule overrides a hook ask (memory.md bug, 2026-12-08), an explicit `false` rule wins over it (VS Code approvals docs, 2026-12).
- Kiro rules: deny > ask > allow, specificity ignored (kiro.dev/docs/permissions, 2026-12); a hook ask can be approved unseen by an allow rule, so today the Kiro loader blocks every ask.
- Claude Code: a hook ask always prompts, also under allow rules and auto mode (code.claude.com permissions docs); the sandbox does not run on native Windows.

## Options

| Option | Pros | Cons |
|---|---|---|
| A. Tool rules allow everything and ask natively for the list; the guard keeps the blocks | Prompts only for the list; Copilot and Kiro asks no longer depend on a hook | The ask list lives in 2 formats (Copilot regex, Kiro globs) |
| B. Sandbox (WSL2 or dev container) | Enforced by the OS | Not on native Windows; hours of setup per device |

**Choice:** A, chosen by the user on 2026-12-09.

## Decisions (user, 2026-12-09)

- Every `git push` asks; force-push stays blocked.
- Every delete asks except in the temp folder; local branch deletes ask.
- SQL writes ask on a local or DEV server (a `dev` part in the host name); any other or unknown server stays blocked.
- Hard stops stay blocked; Git that discards uncommitted work and MCP deletes or sends keep asking.
- PRODUCTION reads stay forbidden unless a read-only login exists (open question).

## Steps

| # | Step | Files | Check | Status |
|---|---|---|---|---|
| 1 | Guard: push, branch delete and every non-temp delete ask; SQL writes ask on local/DEV, deny elsewhere; export the native ask lists | `hooks/guard.mjs` | `node --test` | done |
| 2 | Loaders: an ask the tool's own rules cover is left to them; any other ask is blocked in Kiro and in Copilot's terminal | `hooks/copilot/hook.mjs`, `hooks/kiro/hook.mjs` | `node --test` | done |
| 3 | Installer: Copilot `"/.*/": true` plus ask rules; Kiro shell/MCP/work-folder allow plus ask rules | `install.mjs` | `node --test`, `node install.mjs` | done |
| 4 | Rules, README, smoke test, memory, context | `rules/always.md`, `README.md`, `docs/ai/*` | read through | done |

## Risks

| Risk | Effect | Mitigation / rollback |
|---|---|---|
| Copilot's or Kiro's own matching differs from the loader's check | A push runs without a prompt | Loaders treat only a match of the same pattern as covered; smoke test per tool; revert the branch |
| `chat.tools.global.autoApprove` or "Allow all" may override `false` rules | Copilot asks nothing | The installer does not set them; smoke test |
| Allow-all in Kiro lets through what the user's old rules asked about | Less review in Kiro | Guard denies stay; Kiro is the fallback tool |

## Open questions

| Question | Recommended answer |
|---|---|
| Is there a read-only PRODUCTION login? | Without one, PRODUCTION reads stay forbidden |
