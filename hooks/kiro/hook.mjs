// Kiro PreToolUse hook: a fail-closed loader for ../guard.mjs. Kiro blocks only on exit 2 (any other failure lets the
// tool run), so deny and every failure exit 2 with the reason on stderr.
// An ask passes only when one of Kiro's own shell `ask` rules (KIRO_ASK, which win over its allow rules) prompts for the
// command. Any other ask is blocked: Kiro hands a hook's ask to its own permission check, which approves it without a
// prompt when an allow rule matches (seen 2026-11-26 with `shell allow git *`), so the user runs it instead.
import { pathToFileURL } from 'node:url';

const guard = process.env.NODE_ENV === 'test' && process.env.AI_GUARD_PATH ? pathToFileURL(process.env.AI_GUARD_PATH) : new URL('../guard.mjs', import.meta.url);
try {
  const { decide, readInput, nativeAsk, commandOf } = await import(guard);
  const input = readInput();
  const { decision, reason } = input ? decide(input) : {};
  // only Kiro's shell tools: an MCP tool's `command` argument meets Kiro's MCP allow rule, not its shell ask rule
  const shell = /^(shell|execute_?(bash|pwsh|cmd)|executeBash|executePwsh)$/i.test(input?.tool_name ?? '');
  if (decision === 'ask' && !(shell && nativeAsk('kiro', commandOf(input)))) { process.stderr.write(`Blocked in Kiro: ${reason.replace(/^Confirm: /, '')} Give the user the exact command to run themselves.`); process.exitCode = 2; }
  if (decision === 'deny') { process.stderr.write(reason); process.exitCode = 2; }
} catch (e) {
  process.stderr.write(`Blocked: the guard hook failed (${e?.message ?? e}). Fix .ai/hooks/guard.mjs, then retry.`);
  process.exitCode = 2;
}
