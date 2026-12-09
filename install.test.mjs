import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, cpSync, readdirSync, rmSync, realpathSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { spawnSync } from 'node:child_process';
import { install, loadSetup, frontmatter, parseKiroRules, mergeKiroPermissions, kiroRules, blankJsonc, editJsonc, REPO } from './install.mjs';

const read = (...p) => readFileSync(join(...p), 'utf8');
const readJson = (...p) => JSON.parse(read(...p));
const put = (file, text) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, text); };

const roots = [];
after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

// a copy of this repo (so setup.json can change) and a fake machine: home, VS Code user folder, vault, work folder
function machine() {
  // the real spelling: install.mjs reports paths as they are on disk, and a temp folder can be an 8.3 short name (RUNNER~1)
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'ai-setup-')));
  roots.push(root);
  const repo = join(root, 'repo');
  cpSync(REPO, repo, { recursive: true, filter: (src) => !/[\\/](\.git|node_modules)([\\/]|$)/.test(src) });
  const home = join(root, 'home'), vscodeUser = join(root, 'Code', 'User'), vault = join(root, 'vault'), work = join(root, 'work');
  for (const d of [join(home, '.claude'), join(home, '.kiro', 'settings'), vscodeUser, join(vault, '.obsidian'), join(work, 'Shop', 'code')]) mkdirSync(d, { recursive: true });
  const logs = [];
  const run = (extra = {}) => install({ repo, home, vscodeUser, work, vault, which: () => false, log: (l) => logs.push(l), ...extra });
  const setSetup = (change) => { const f = join(repo, 'setup.json'); const s = JSON.parse(read(f)); change(s); writeFileSync(f, JSON.stringify(s, null, 2)); };
  return { root, repo, home, vscodeUser, vault, work, run, logs, setSetup };
}

test('setup.json names exactly the components the repo has', () => {
  const s = loadSetup(REPO);
  assert.equal(Object.keys(s.skills).length, 8);
  assert.deepEqual(Object.keys(s.agents).sort(), ['challenger', 'researcher', 'reviewer', 'security', 'tester']);
  const m = machine();
  mkdirSync(join(m.repo, 'skills', 'extra'));
  assert.throws(() => loadSetup(m.repo), /setup.json skills: lists \[.*\] but the repo has \[.*extra.*\]/);
});

test('every skill fits the format: name = folder, a description up to 1,024 characters, a body under 500 lines', () => {
  for (const skill of Object.keys(loadSetup(REPO).skills)) {
    const { meta, body } = frontmatter(read(REPO, 'skills', skill, 'SKILL.md').replace(/\r\n/g, '\n'));
    assert.equal(meta.name, skill);
    assert.ok(meta.description && meta.description.length <= 1024, `${skill}: description length ${meta.description?.length}`);
    assert.ok(body.split('\n').length < 500, `${skill}: body has ${body.split('\n').length} lines`);
  }
});

test('no duplicates: the README lists exactly the skills and helpers in setup.json, and no always-on rule is copied into a skill or helper', () => {
  const s = loadSetup(REPO), readme = read(REPO, 'README.md');
  assert.deepEqual([...readme.matchAll(/^\| `\/([\w-]+)` \|/gm)].map((m) => m[1]).sort(), Object.keys(s.skills).sort());
  assert.deepEqual([...readme.matchAll(/^\| `(\w+)` \| (?!`)/gm)].map((m) => m[1]).sort(), Object.keys(s.agents).sort());
  // every always-on sentence of 8+ words loads in every session already; a verbatim copy elsewhere is paid twice
  const sentences = read(REPO, 'rules', 'always.md').split(/(?<=[.;:])\s+|\n/).map((x) => x.replace(/^[-#\s]+/, '').trim()).filter((x) => x.split(/\s+/).length >= 8);
  const files = [...Object.keys(s.skills).flatMap((k) => readdirSync(join(REPO, 'skills', k)).filter((f) => f.endsWith('.md')).map((f) => join(REPO, 'skills', k, f))),
    ...Object.keys(s.agents).map((k) => join(REPO, 'agents', `${k}.md`))];
  for (const f of files) for (const x of sentences) assert.ok(!readFileSync(f, 'utf8').includes(x), `${f} repeats always.md: "${x}"`);
});

test('the repo state files stay in their caps: context.md up to 500 words, memory.md under 1.5k tokens (characters / 4)', () => {
  const words = read(REPO, 'docs', 'ai', 'context.md').split(/\s+/).filter(Boolean).length;
  assert.ok(words <= 500, `docs/ai/context.md has ${words} words; replace stale lines`);
  const chars = read(REPO, 'docs', 'ai', 'memory.md').replace(/\r\n/g, '\n').length;
  assert.ok(chars < 6000, `docs/ai/memory.md has ${chars} characters (~${Math.round(chars / 4)} tokens); move superseded or change-log rows to memory-archive.md`);
});

test('a first install writes every tool format, merges user settings and keeps what is not ours', () => {
  const m = machine();
  // what a machine has before the first install
  put(join(m.home, '.claude', 'settings.json'), JSON.stringify({ model: 'sonnet', outputStyle: 'Concise', theme: 'dark', permissions: { deny: ['Read(./secret/**)'] } }, null, 4));
  put(join(m.vscodeUser, 'settings.json'), JSON.stringify({ 'workbench.colorTheme': 'Dark+', 'chat.tools.terminal.autoApprove': { '/^npm test$/': true } }, null, 4));
  put(join(m.home, '.kiro', 'settings', 'permissions.yaml'), [
    'rules:', '  - capability: shell', '    effect: allow', '    match:', '      - "npm *"', '',
  ].join('\n'));
  put(join(m.work, '.mcp.json'), JSON.stringify({ mcpServers: { github: { type: 'http', url: 'https://x' }, mlflow: { type: 'stdio', command: 'mlflow' } } }));
  put(join(m.work, '.vscode', 'mcp.json'), JSON.stringify({ servers: { github: { type: 'http', url: 'https://x' }, atlassian: { type: 'http', url: 'https://x' }, mine: { type: 'stdio', command: 'x' } } }));
  put(join(m.home, '.kiro', 'settings', 'mcp.json'), JSON.stringify({ mcpServers: { atlassian: { url: 'https://x' }, github: { type: 'http', url: 'https://x' }, mine: { command: 'x' } } }));
  put(join(m.work, 'AGENTS.md'), '# my own rules\n');
  put(join(m.work, '.ai-device.json'), JSON.stringify({ profile: 'home', tools: ['claude', 'kiro'], vault: m.vault, mcpSynced: ['atlassian', 'github'] }));

  const r = m.run({ vault: undefined });

  // user-level files: the old text is kept in the backup
  const [stamp] = readdirSync(join(m.work, '.ai', 'backup'));
  assert.equal(read(m.work, '.ai', 'backup', stamp, 'user', '.claude', 'settings.json'), JSON.stringify({ model: 'sonnet', outputStyle: 'Concise', theme: 'dark', permissions: { deny: ['Read(./secret/**)'] } }, null, 4));
  assert.deepEqual(r.tools, ['claude', 'copilot', 'kiro']);
  assert.equal(r.vault, m.vault, 'the vault comes from the device file');

  // rules: one always-on file for all 3 tools; path rules per tool
  assert.match(read(m.work, 'AGENTS.md'), /^<!-- Generated from AI-Setup\/rules\/always.md[\s\S]*# Always-on rules/);
  assert.equal(read(m.work, 'CLAUDE.md'), '@AGENTS.md\n');
  assert.match(read(m.work, '.claude/rules/sql.md'), /^---\npaths:\n {2}- "\*\*\/\*\.sql"/);
  assert.match(read(m.work, '.github/instructions/python.instructions.md'), /^---\napplyTo: "\*\*\/\*\.py"/);
  assert.match(read(m.work, '.kiro/steering/sql.md'), /inclusion: fileMatch\nfileMatchPattern: "\*\*\/\*\.sql"/);
  assert.ok(!existsSync(join(m.work, '.github/copilot-instructions.md')) && !existsSync(join(m.work, '.kiro/steering/always.md')), 'AGENTS.md is the one always-on file');
  // the user's own AGENTS.md was moved aside, not lost
  const backups = readdirSync(join(m.work, '.ai', 'backup'));
  assert.equal(read(m.work, '.ai', 'backup', backups[0], 'AGENTS.md'), '# my own rules\n');

  // skills: copied to all 3 tools, tests left out; Kiro gets name and description only
  for (const dir of ['.claude/skills', '.github/skills', '.kiro/skills']) {
    assert.ok(existsSync(join(m.work, dir, 'obsidian', 'scripts', 'vault.mjs')), dir);
    assert.ok(!existsSync(join(m.work, dir, 'obsidian', 'scripts', 'vault.test.mjs')), dir);
  }
  assert.match(read(m.work, '.claude/skills/pplan/SKILL.md'), /argument-hint:/);
  assert.doesNotMatch(read(m.work, '.kiro/skills/pplan/SKILL.md').split('---')[1], /argument-hint/);
  assert.match(read(m.work, '.kiro/skills/pplan/SKILL.md'), /Expected input after the slash command: <goal or feature>/);

  // agents: the tier becomes each tool's model; effort where the tool has it
  assert.match(read(m.work, '.claude/agents/tester.md'), /\nmodel: haiku\neffort: low\ntools: "Read, Grep, Glob, Bash, PowerShell"\n/);
  assert.match(read(m.work, '.github/agents/reviewer.agent.md'), /\nmodel: "Claude Sonnet 5\.5 \(copilot\)"\nreasoning-effort: high\n/);
  const kiroAgent = readJson(m.work, '.kiro/agents/challenger.json');
  const kiroHookCmd = `node "${m.work.replace(/\\/g, '/')}/.ai/hooks/kiro/hook.mjs"`;
  assert.equal(kiroAgent.model, 'claude-opus-5.5');
  assert.equal(kiroAgent.hooks[0].action.command, kiroHookCmd);
  assert.ok(!('effort' in kiroAgent));

  // hooks: one guard, a loader per tool
  for (const f of ['.ai/hooks/guard.mjs', '.ai/hooks/claude/hook.mjs', '.ai/hooks/copilot/hook.mjs', '.ai/hooks/kiro/hook.mjs', '.ai/templates/common/docs/ai/context.md']) assert.ok(existsSync(join(m.work, f)), f);
  // the Git hooks are LF even from a CRLF checkout: a \r would refuse every commit
  writeFileSync(join(m.repo, 'hooks', 'git', 'hook.sh'), read(m.repo, 'hooks', 'git', 'hook.sh').replace(/\n/g, '\r\n'));
  m.run({ vault: undefined });
  assert.ok(!read(m.work, '.ai', 'hooks', 'git', 'pre-commit').includes('\r'));
  // Copilot's guard is user-level, with the loader's full path, so it also runs in a subfolder
  const copilotHook = readJson(m.home, '.copilot', 'hooks', 'guard.json').hooks.preToolUse[0];
  assert.equal(copilotHook.timeoutSec, 10);
  assert.equal(copilotHook.powershell, `node "${m.work.replace(/\\/g, '/')}/.ai/hooks/copilot/hook.mjs"`);
  assert.ok(!existsSync(join(m.work, '.github/hooks/guard.json')));
  const kiroGuard = readJson(m.work, '.kiro/hooks/guard.json').hooks[0];
  assert.equal(kiroGuard.trigger, 'PreToolUse');
  assert.equal(kiroGuard.action.command, kiroHookCmd);

  // ~/.claude/settings.json: auto mode, the hook, built-ins off; the user's keys and indent stay
  const claudeText = read(m.home, '.claude', 'settings.json');
  const claude = JSON.parse(claudeText);
  assert.match(claudeText, /^\{\n {4}"/);
  assert.equal(claude.permissions.defaultMode, 'auto');
  assert.equal(claude.autoMemoryEnabled, false);
  assert.ok(!('outputStyle' in claude));
  assert.equal(claude.theme, 'dark');
  assert.equal(claude.model, 'sonnet', 'a model the user picked stays');
  assert.ok(claude.permissions.deny.includes('Read(./secret/**)') && claude.permissions.deny.includes('Read(**/*.mdenc)'));
  assert.ok(claude.permissions.deny.some((r) => r.startsWith('Edit(') && r.endsWith('/.ai/hooks/**)')));
  assert.ok(claude.permissions.deny.some((r) => r.startsWith('Edit(') && r.endsWith('/.kiro/hooks/**)')));
  assert.ok(claude.permissions.deny.some((r) => r.startsWith('Edit(') && r.endsWith('/.kiro/agents/**)')));
  assert.ok(claude.hooks.PreToolUse[0].hooks[0].args[0].endsWith('/.ai/hooks/claude/hook.mjs'));

  // VS Code: hooks on, Claude's files off for Copilot, memory off, never-auto-approve rules next to the user's
  const vs = readJson(m.vscodeUser, 'settings.json');
  assert.equal(vs['chat.useHooks'], true);
  assert.equal(vs['chat.useClaudeHooks'], false);
  assert.equal(vs['chat.agentSkillsLocations']['.claude/skills'], false);
  assert.equal(vs['chat.copilot.memory.local.enabled'], false);
  assert.equal(vs['chat.tools.terminal.autoApprove']['/^npm test$/'], true);
  // every terminal command runs, except the ask rules (an explicit false wins over /.*/)
  assert.equal(vs['chat.tools.terminal.autoApprove']['/.*/'], true);
  assert.ok(Object.entries(vs['chat.tools.terminal.autoApprove']).some(([k, v]) => v === false && k.includes('push')));
  assert.equal(vs['chat.tools.edits.autoApprove']['**/*.mdenc'], false);
  assert.equal(vs['chat.tools.edits.autoApprove']['**/.ai/hooks/**'], false);
  assert.equal(vs['chat.tools.edits.autoApprove']['**/.kiro/hooks/**'], false);
  assert.equal(vs['chat.tools.edits.autoApprove']['**/.kiro/agents/**'], false);
  assert.equal(vs['workbench.colorTheme'], 'Dark+');
  assert.equal(vs['github.copilot.chat.githubMcpServer.enabled'], false);

  // Kiro: the user's rule stays, ours are added once
  const kiro = read(m.home, '.kiro', 'settings', 'permissions.yaml');
  assert.match(kiro, /- capability: shell\n {4}effect: allow/);
  assert.match(kiro, /"\*\*\/\*\.mdenc"/);
  assert.match(kiro, /\{"capability":"shell","match":\["\*git push\*".*"effect":"ask"\}/);
  assert.match(kiro, /\{"capability":"shell","match":\["\*"\],"effect":"allow"\}/);

  // MCP: Atlassian added, the retired servers gone, local ones kept
  const mcp = readJson(m.work, '.mcp.json').mcpServers;
  assert.deepEqual(Object.keys(mcp).sort(), ['atlassian', 'mlflow']);
  assert.deepEqual(mcp.atlassian.tools, ['*']);
  assert.ok(!('type' in readJson(m.work, '.kiro/settings/mcp.json').mcpServers.atlassian));
  assert.deepEqual(Object.keys(readJson(m.work, '.vscode/mcp.json').servers), ['mine']);
  assert.deepEqual(Object.keys(readJson(m.home, '.kiro', 'settings', 'mcp.json').mcpServers), ['mine']);


  // the device file: machine facts and manifest, the old keys kept
  const device = readJson(m.work, '.ai-device.json');
  assert.equal(device.vault, m.vault);
  assert.deepEqual(device.projects, ['Shop']);
  assert.equal(device.profile, 'home');
  assert.deepEqual(device.mcpSynced, ['atlassian']);
  assert.ok(device.manifest.files.includes('.claude/skills/review/SKILL.md'));
  assert.ok(m.work && read(m.work, '.ignore').includes('/AI-Setup/'));

  // a second run changes nothing, also from a shell that spells the path in lower case (Windows paths ignore case)
  const again = m.run();
  assert.deepEqual(again.changes, []);
  const lower = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
  assert.deepEqual(m.run({ work: lower(m.work), home: lower(m.home), vault: lower(m.vault), repo: lower(m.repo) }).changes, []);
});

test('Claude settings that Claude Code saved with its own key order are no change', () => {
  const m = machine();
  m.run();
  const file = join(m.home, '.claude', 'settings.json');
  const s = readJson(file);
  const hook = s.hooks.PreToolUse[0].hooks[0];
  s.hooks.PreToolUse[0].hooks[0] = Object.fromEntries(Object.entries(hook).reverse());
  put(file, JSON.stringify(Object.fromEntries(Object.entries(s).reverse())));
  assert.deepEqual(m.run().changes, []);
});

test('the main model is set when none is, and a later /model choice is kept', () => {
  const m = machine();
  const file = join(m.home, '.claude', 'settings.json');
  m.run();
  assert.equal(readJson(file).model, 'opus');
  // built-in agents that name no model run on the balanced tier, not on the main model
  assert.equal(readJson(file).env.CLAUDE_CODE_SUBAGENT_MODEL, 'sonnet');
  put(file, JSON.stringify({ ...readJson(file), model: 'sonnet' }, null, 2) + '\n');
  m.run();
  assert.equal(readJson(file).model, 'sonnet');
  m.setSetup((s) => { s.models.deep.claude = 'opus[1m]'; });
  m.run();
  assert.equal(readJson(file).model, 'sonnet', 'a model upgrade does not override the user');
  m.setSetup((s) => { s.tools.claude = false; });
  m.run();
  assert.ok(!('env' in readJson(file)), 'Claude turned off removes the built-in agent model');
});

test('VS Code settings with comments are merged in place: comments stay, a second run changes nothing, off removes our keys', () => {
  const m = machine();
  const file = join(m.vscodeUser, 'settings.json');
  const mine = '{\n    // my theme\n    "workbench.colorTheme": "Dark+", /* keep */\n    "chat.useHooks": false,\n    "editor.fontSize": 14,\n}\n';
  put(file, mine);
  m.run();
  const text = read(file);
  assert.match(text, /\/\/ my theme\n {4}"workbench\.colorTheme": "Dark\+", \/\* keep \*\//);
  const parsed = JSON.parse(blankJsonc(text));
  assert.equal(parsed['chat.useHooks'], true);
  assert.equal(parsed['editor.fontSize'], 14);
  assert.equal(parsed['chat.tools.edits.autoApprove']['**/*.mdenc'], false);
  assert.deepEqual(m.run().changes, []);
  m.setSetup((s) => { s.tools.copilot = false; });
  m.run();
  const off = read(file);
  assert.match(off, /\/\/ my theme/);
  // VS Code still hosts Claude Code, so its GitHub MCP server stays off while GitHub is retired
  assert.deepEqual(Object.keys(JSON.parse(blankJsonc(off))).sort(), ['editor.fontSize', 'github.copilot.chat.githubMcpServer.enabled', 'workbench.colorTheme']);
  assert.equal(editJsonc('{}', {}, { a: 1 }), '{\n  "a": 1\n}');
  // removing the last 2 keys together keeps the closing brace
  for (const text of ['{"x":1,"a":2,"b":3}', '{"x":1,"a":2,"b":3,}', '{\n  "x": 1,\n  // mine\n  "a": 2,\n  "b": 3\n}\n']) {
    assert.deepEqual(JSON.parse(blankJsonc(editJsonc(text, { x: 1, a: 2, b: 3 }, { x: 1 }))), { x: 1 }, text);
  }
});

test('the secret scan: the global core.hooksPath is set with gitleaks found, kept off a user\'s own, and refuses a commit holding a secret', () => {
  const m = machine();
  const gitconfig = join(m.home, '.gitconfig');
  const env = { ...process.env, GIT_CONFIG_GLOBAL: gitconfig };
  const git = (cwd, ...a) => spawnSync('git', a, { cwd, env, encoding: 'utf8' });
  const hooksPath = () => git(m.root, 'config', '--global', '--get', 'core.hooksPath').stdout.trim();
  const withGitleaks = { which: (c) => c === 'gitleaks' };
  const hooksDir = join(m.work, '.ai', 'hooks', 'git').replace(/\\/g, '/');

  // without gitleaks: nothing set, the install says how to get it
  assert.ok(m.run().warnings.some((w) => /gitleaks not found \(Windows: winget install/.test(w)));
  assert.equal(hooksPath(), '');
  m.run(withGitleaks);
  assert.equal(hooksPath(), hooksDir);
  assert.deepEqual(m.run(withGitleaks).changes, []);

  // a commit runs the scan, then the repo's own hook; a fake gitleaks stands in for the real one
  const bin = join(m.root, 'bin'), repo = join(m.root, 'r');
  put(join(bin, 'gitleaks'), '#!/bin/sh\nexit $FAKE_LEAK\n');
  mkdirSync(repo);
  git(repo, 'init', '-q');
  put(join(repo, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\necho own > own-hook-ran\n');
  if (process.platform !== 'win32') { chmodSync(join(bin, 'gitleaks'), 0o755); chmodSync(join(repo, '.git', 'hooks', 'pre-commit'), 0o755); }
  put(join(repo, 'a.txt'), 'x');
  git(repo, 'add', 'a.txt');
  const commit = (leak) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'x'],
    { cwd: repo, encoding: 'utf8', env: { ...env, FAKE_LEAK: leak, PATH: `${bin}${delimiter}${process.env.PATH}` } });
  const refused = commit('1');
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /Commit refused: the staged changes hold a secret/);
  assert.ok(!existsSync(join(repo, 'own-hook-ran')));
  assert.equal(commit('0').status, 0);
  assert.ok(existsSync(join(repo, 'own-hook-ran')), 'the repo\'s own pre-commit still runs');

  // a run that misses gitleaks (a shell started before the install) keeps the scan on; only setup.json turns it off
  assert.ok(m.run().warnings.some((w) => /the secret scan stays on/.test(w)));
  assert.equal(hooksPath(), hooksDir);
  m.setSetup((s) => { s.hooks['secret-scan'] = false; });
  m.run();
  assert.equal(hooksPath(), '');
  assert.ok(!existsSync(join(m.work, '.ai', 'hooks', 'git')));
  // a hooksPath of the user's is never replaced
  m.setSetup((s) => { s.hooks['secret-scan'] = true; });
  git(m.root, 'config', '--global', 'core.hooksPath', '/mine');
  assert.ok(m.run(withGitleaks).warnings.some((w) => /core\.hooksPath is already \/mine/.test(w)));
  assert.equal(hooksPath(), '/mine');
});

test('an existing Atlassian entry, and so its sign-in, is left as it is', () => {
  const m = machine();
  put(join(m.work, '.mcp.json'), JSON.stringify({ mcpServers: { atlassian: { type: 'http', url: 'https://mcp.atlassian.com/v2/mcp', headers: { 'X-Mine': '1' } } } }));
  m.run();
  assert.deepEqual(readJson(m.work, '.mcp.json').mcpServers.atlassian.headers, { 'X-Mine': '1' });
});

test('false in setup.json removes only that component; a tool turned off loses its files and settings', () => {
  const m = machine();
  m.run();
  const userFile = join(m.work, '.claude', 'skills', 'my-own', 'SKILL.md');
  put(userFile, 'mine');
  m.setSetup((s) => { s.skills.handoff = false; s.agents.tester.on = false; });
  const r = m.run();
  assert.ok(r.changes.every((c) => /handoff|tester|\.ai-device\.json/.test(c)), r.changes.join('\n'));
  for (const dir of ['.claude/skills', '.github/skills', '.kiro/skills']) assert.ok(!existsSync(join(m.work, dir, 'handoff')), dir);
  assert.ok(!existsSync(join(m.work, '.claude/agents/tester.md')));
  assert.ok(existsSync(join(m.work, '.claude/skills/pplan/SKILL.md')) && existsSync(userFile));

  m.setSetup((s) => { s.tools.kiro = false; });
  m.run();
  assert.ok(!existsSync(join(m.work, '.kiro', 'skills')) && !existsSync(join(m.work, '.kiro', 'hooks', 'guard.json')));
  assert.doesNotMatch(read(m.home, '.kiro', 'settings', 'permissions.yaml'), /mdenc/);
});

test('a tool turned off in .ai-device.json is removed on that device only, and stays off on later runs', () => {
  const m = machine();
  m.run();
  const f = join(m.work, '.ai-device.json');
  writeFileSync(f, JSON.stringify({ ...readJson(f), tools: { copilot: false } }));
  m.run();
  assert.ok(!existsSync(join(m.work, '.github', 'skills')) && !existsSync(join(m.home, '.copilot', 'hooks', 'guard.json')));
  assert.ok(existsSync(join(m.work, '.claude', 'skills', 'pplan', 'SKILL.md')) && existsSync(join(m.work, '.kiro', 'skills', 'pplan', 'SKILL.md')));
  // Copilot's tools field would make Claude Code skip the server, so it goes from the entry that was already there
  assert.ok(!('tools' in readJson(m.work, '.mcp.json').mcpServers.atlassian));
  assert.equal(m.run().changes.length, 0);
});

test('turning the guard off removes the Copilot hook file only while it is still ours', () => {
  const m = machine();
  m.run();
  const f = join(m.home, '.copilot', 'hooks', 'guard.json');
  writeFileSync(f, '{"version":1,"hooks":{}}');
  m.setSetup((s) => { s.hooks.guard = false; });
  m.run();
  assert.equal(read(f), '{"version":1,"hooks":{}}');
});

test('Claude built-ins listed in off are turned off, the user\'s own keys stay, and a built-in taken off the list comes back', () => {
  const m = machine();
  put(join(m.home, '.claude', 'settings.json'), JSON.stringify({ env: { MINE: '1' }, skillOverrides: { pdf: 'name-only' } }));
  m.run();
  let s = readJson(m.home, '.claude', 'settings.json');
  assert.equal(s.skillOverrides.simplify, 'off');
  assert.equal(s.skillOverrides.pdf, 'name-only');
  assert.equal(s.disableClaudeAiConnectors, true);
  assert.equal(s.env.MINE, '1');
  assert.ok(s.permissions.deny.includes('Agent(Plan)'));

  m.setSetup((x) => { delete x.off['claude-settings'].skillOverrides.simplify; delete x.off['claude-settings'].disableClaudeAiConnectors; x.off['claude-agents'] = []; });
  m.run();
  s = readJson(m.home, '.claude', 'settings.json');
  assert.ok(!('simplify' in s.skillOverrides) && s.skillOverrides.loop === 'off' && s.skillOverrides.pdf === 'name-only');
  assert.ok(!('disableClaudeAiConnectors' in s) && !s.permissions.deny.includes('Agent(Plan)'));
  assert.equal(m.run().changes.length, 0);
});

test('a list of tools in setup.json installs a skill, an agent or an MCP server only for those tools', () => {
  const m = machine();
  m.run();
  // a server the user added by hand stays when ours moves to Kiro only
  const mcp = readJson(m.work, '.mcp.json');
  mcp.mcpServers.mine = { type: 'stdio', command: 'x' };
  put(join(m.work, '.mcp.json'), JSON.stringify(mcp));
  m.setSetup((s) => { s.skills.handoff = ['kiro']; s.agents.tester.on = ['claude']; s.mcp.atlassian = ['kiro']; });
  m.run();
  assert.ok(existsSync(join(m.work, '.kiro/skills/handoff/SKILL.md')));
  for (const dir of ['.claude/skills', '.github/skills']) assert.ok(!existsSync(join(m.work, dir, 'handoff')), dir);
  assert.ok(existsSync(join(m.work, '.claude/agents/tester.md')));
  assert.ok(!existsSync(join(m.work, '.github/agents/tester.agent.md')) && !existsSync(join(m.work, '.kiro/agents/tester.json')));
  assert.ok('atlassian' in readJson(m.work, '.kiro/settings/mcp.json').mcpServers);
  assert.deepEqual(Object.keys(readJson(m.work, '.mcp.json').mcpServers), ['mine']);
  assert.deepEqual(m.run().changes, [], 'a second run changes nothing');
  for (const [set, msg] of [[(s) => { s.skills.handoff = ['claude', 'cursor']; }, /skills\.handoff must be true, false or a list of tools/],
    [(s) => { s.skills.handoff = true; s.agents.tester.on = []; }, /agents\.tester needs on/], [(s) => { s.agents.tester.on = true; s.mcp.atlassian = ['vim']; }, /mcp\.atlassian must be/]]) {
    m.setSetup(set);
    assert.throws(() => m.run(), msg);
  }
});

test('Kiro rules are matched by content, so a rule Kiro rewrote in block style is not duplicated', () => {
  const rules = kiroRules({ work: 'C:/w', vault: 'C:/v', home: 'C:/h', temp: 'C:/t' });
  const first = mergeKiroPermissions('', { rules, managed: {} });
  // Kiro saved the file: comments gone, one rule rewritten in block style
  const deny = rules.find((r) => r.capability === 'shell' && r.effect === 'deny');
  const rewritten = first.replace(`  - ${JSON.stringify(deny)}`, ['  - capability: shell', '    match:', ...deny.match.map((x) => `      - "${x}"`), '    effect: deny'].join('\n'));
  assert.equal(parseKiroRules(rewritten).items.length, rules.length);
  const second = mergeKiroPermissions(rewritten, { rules, managed: { kiroRules: rules } });
  assert.equal(second, first);
  assert.equal(mergeKiroPermissions('other: 1\n', { rules: [], managed: {} }), 'other: 1\nrules: []\n');
});

test('Kiro files in any valid shape come out as valid YAML with one rules list', () => {
  const rules = [{ capability: 'fs_read', effect: 'allow' }];
  const merge = (text, r = rules) => mergeKiroPermissions(text, { rules: r, managed: {} });
  const ours = JSON.stringify(rules[0]);
  // a list at indent 0: ours at indent 0 too
  assert.equal(merge('rules:\n- capability: shell\n  effect: allow\n'), `rules:\n- capability: shell\n  effect: allow\n- ${ours}\n`);
  for (const text of ['rules: []\n', 'rules: # mine\n', 'rules:\n']) assert.equal(merge(text), `rules:\n  - ${ours}\n`, text);
  // nothing left: an empty list, never a bare `rules:` (null), which makes Kiro deny every call
  assert.equal(merge('rules:\n', []), 'rules: []\n');
  // an inline list is refused instead of getting a second rules: key
  assert.throws(() => merge('rules: [{"capability":"shell","effect":"allow"}]\n'), /inline rules/);
});

test('a vault that fails the check this run keeps the saved one', () => {
  const m = machine();
  m.run();
  const saved = readJson(m.work, '.ai-device.json').vault;
  assert.ok(saved);
  m.run({ vault: join(m.root, 'typo') });
  assert.equal(readJson(m.work, '.ai-device.json').vault, saved);
  assert.ok(m.logs.some((l) => /typo has no \.obsidian folder/.test(l)));
});

test('Claude settings with comments and broken VS Code settings are left alone, and a dry run writes nothing', () => {
  const m = machine();
  const commented = '{\n  // mine\n  "a": 1,\n}\n';
  const broken = '{ "a": 1 \n';
  put(join(m.home, '.claude', 'settings.json'), commented);
  put(join(m.vscodeUser, 'settings.json'), broken);
  const dry = m.run({ dryRun: true });
  assert.ok(dry.changes.length > 0);
  assert.ok(!existsSync(join(m.work, 'AGENTS.md')) && !existsSync(join(m.work, '.ai-device.json')));
  const r = m.run();
  assert.ok(r.warnings.some((w) => /settings\.json is not plain JSON/.test(w)));
  assert.ok(r.warnings.some((w) => /settings\.json is not valid JSON/.test(w)));
  assert.equal(read(m.home, '.claude', 'settings.json'), commented);
  assert.equal(read(m.vscodeUser, 'settings.json'), broken);
});

test('a file of ours edited by hand goes to the backup before the install overwrites it; an update from the repo does not', () => {
  const m = machine();
  m.run();
  const skill = join(m.work, '.claude', 'skills', 'pplan', 'SKILL.md');
  writeFileSync(join(m.repo, 'skills', 'pplan', 'SKILL.md'), read(m.repo, 'skills', 'pplan', 'SKILL.md') + '\nrepo update\n');
  m.run();
  assert.match(read(skill), /repo update/);
  assert.ok(!existsSync(join(m.work, '.ai', 'backup')) || !readdirSync(join(m.work, '.ai', 'backup')).some((s) => existsSync(join(m.work, '.ai', 'backup', s, '.claude', 'skills', 'pplan'))), 'a repo update is no hand edit');
  writeFileSync(skill, 'my hand edit\n');
  m.run();
  assert.match(read(skill), /repo update/);
  const saved = readdirSync(join(m.work, '.ai', 'backup')).map((s) => join(m.work, '.ai', 'backup', s, '.claude', 'skills', 'pplan', 'SKILL.md')).filter((f) => existsSync(f));
  assert.deepEqual(saved.map((f) => read(f)), ['my hand edit\n']);
});

test('--check drift ignores the device file, which changes with a new project folder', () => {
  const m = machine();
  m.run();
  mkdirSync(join(m.work, 'Other', 'code'), { recursive: true });
  const r = m.run({ dryRun: true, check: true });
  assert.ok(r.changes.some((c) => c.endsWith('.ai-device.json')), 'the device file would change');
  assert.deepEqual(r.drift, []);
  writeFileSync(join(m.work, 'AGENTS.md'), 'edited\n');
  assert.deepEqual(m.run({ dryRun: true, check: true }).drift.map((c) => c.split(' ')[0]), ['backup', 'write'], 'a hand edit is drift');
});
