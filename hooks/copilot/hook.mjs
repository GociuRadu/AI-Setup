// GitHub Copilot preToolUse hook: a fail-closed loader for ../guard.mjs. The decision goes out in both shapes Copilot reads:
// VS Code agent mode reads hookSpecificOutput.permissionDecision (Claude's shape; a top-level field alone is ignored,
// seen in VS Code 1.147, 2026-11-26), the Copilot CLI harness reads the top-level { permissionDecision,
// permissionDecisionReason }. {} lets the call through. A failure prints a deny and exits 2, which both treat as a block.
// Copilot lets the call run when the hook times out, so the guard stays fast (regex checks first).
// A terminal command's ask stays an ask only when one of Copilot's own `false` rules (COPILOT_ASK) also prompts for it:
// its approve-all rule overrides a hook ask (seen 2026-12-08), so any other terminal ask is blocked.
import { pathToFileURL } from 'node:url';

const guard = process.env.NODE_ENV === 'test' && process.env.AI_GUARD_PATH ? pathToFileURL(process.env.AI_GUARD_PATH) : new URL('../guard.mjs', import.meta.url);
const out = (decision, reason) => ({
  permissionDecision: decision, permissionDecisionReason: reason,
  hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
});
try {
  const { decide, readInput, nativeAsk, commandOf } = await import(guard);
  const input = readInput();
  let { decision, reason } = input ? decide(input) : {};
  const command = input && commandOf(input);
  if (decision === 'ask' && typeof command === 'string' && !nativeAsk('copilot', command)) {
    decision = 'deny';
    reason = `Blocked in Copilot: ${reason.replace(/^Confirm: /, '')} Give the user the exact command to run themselves.`;
  }
  process.stdout.write(JSON.stringify(decision ? out(decision, reason) : {}));
} catch (e) {
  const reason = `Blocked: the guard hook failed (${e?.message ?? e}). Fix .ai/hooks/guard.mjs, then retry.`;
  process.stdout.write(JSON.stringify(out('deny', reason)));
  process.stderr.write(reason);
  process.exitCode = 2;
}
