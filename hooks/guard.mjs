// PreToolUse guard shared by Claude Code, GitHub Copilot and Kiro; a small fail-closed loader per tool (hooks/<tool>/hook.mjs)
// turns its decision into that tool's output. decide(input) returns { decision: 'deny' | 'ask' | null, reason }.
// Deny (only the user runs it):
// - shell commands that send writing SQL (DML, DDL, EXEC, ...) through a database client to a server that is not local or
//   DEV (unknown counts as PRODUCTION), inline, piped or from a script, and tools that only write databases;
// - hard stops: force-push, deleting Docker volumes, production compose files, release scripts, SSH, Hostinger anything
//   but reads, Atlassian executeDestructive;
// - run by the user only: data loaders, publishing, cloud CLIs, gh merges, repo deletes and releases;
// - Git that skips the hooks and so the secret scan (--no-verify, commit -n, core.hooksPath);
// - secret files (.env, local.env, ...) and the workspace's personal/ folder, by shell (redirects included) or file tools;
// - installed guard and hook files (.ai/hooks/, .kiro/hooks/, ~/.copilot/hooks/guard.json, ~/.claude/settings.json,
//   ~/.kiro/settings/permissions.yaml) against writes, edits or deletes (reads stay open; edit AI-Setup/ instead);
// - encrypted .mdenc notes, by name, anywhere;
// - a read of the whole Obsidian vault: the agent retries on one folder, so the user sees no prompt.
// Ask, only what publishes or cannot be undone: git push, deleting a branch, Git that discards uncommitted work, any delete
// outside the temp folder, writing SQL on a local or DEV server, the vault's Personal folder, and MCP tools that delete,
// trash or send. Everything else runs (HTTP calls included): an ask nobody reads protects nothing.
// Each tool's own rules approve everything else and ask for the shell commands in COPILOT_ASK / KIRO_ASK (install.mjs
// writes them); the Copilot and Kiro loaders block an ask those rules do not cover, since their approve-all would let it run.
// This guard catches accidents, it is not a sandbox. shortcut: matches command text and path arguments only (strings in
// inline -c/-e code included); code that opens its own connection or builds a command at run time is not seen. A bypass
// is fixed when an agent was seen using one (/improve), not for every one a review can think of.
// Speed: every check is a regex on the call; the file system is touched only for paths a regex already picked out.
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { resolve, relative, isAbsolute, join, dirname, basename } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const CLIENT = /\b(sqlcmd|osql|isql|bcp|psql|pgcli|mysql|mysqlsh|mariadb|sqlite3|duckdb|mssql-cli|usql|sqlplus|mongosh|Invoke-Sqlcmd|Invoke-DbaQuery|pyodbc|pymssql|psycopg2?|pg8000|sqlalchemy|mssql|tedious|oracledb)\b/i;
// tools whose job is to write a database
// admin tools that name their server: denied off local and DEV, asked on them (a local _test database)
const DB_ADMIN = /\b(dropdb|createdb|mysqladmin)\b/i;
const WRITE_TOOL = /\b(pg_restore|sqlpackage|mysqlimport|Import-Dba\w+|Write-Dba\w+|Invoke-DbaDbDataMasking|flyway|liquibase|alembic\s+(upgrade|downgrade)|dotnet\s+ef\s+database\s+update|prisma\s+migrate\s+(deploy|reset)|knex\s+migrate)\b/i;
// \copy starts with a backslash, so it sits outside the \b group
// (mongosh: insertOne, deleteMany, ...)
const WRITE = /\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|DROP|CREATE|ALTER|EXEC|EXECUTE|GRANT|REVOKE|DENY|BACKUP|RESTORE|DBCC|INTO|sp_rename|sp_executesql|sp_configure|setval|pg_terminate_backend|dblink_exec|xp_cmdshell|(?:insert|update|delete|replace)(?:One|Many))\b|\\copy\b/i;
// statements that change data or the server without those words, counted only at the start of a statement, so a column
// or a LIKE '%copy%' in a read does not count
const WRITE_STMT = /(?:^|;)\s*(?:(?:CALL|COPY|KILL|SHUTDOWN|VACUUM|REINDEX|CLUSTER|REFRESH|OPTIMIZE|FLUSH|LOCK|UNLOCK|RENAME|ATTACH|DETACH|ENABLE|DISABLE|LOAD|REPLACE|UPSERT|DISCARD|REASSIGN|IMPORT)\b|COMMENT\s+ON\b|SET\s+(?:GLOBAL|PERSIST)\b|PRAGMA\s+[\w.]+\s*=)/im;
const writesSql = (text) => WRITE.test(text) || WRITE_STMT.test(text);
// script input: -i/-f/-InputFile/--file (a .sql path), or a < redirect (any file)
const FILES = /(?:\s-[if]\s*|\s-InputFile\s+|\s--file[=\s]+)("[^"]+\.sql"|'[^']+\.sql'|[^\s"']+\.sql)\b|<\s*("[^"]+"|'[^']+'|[^\s<>|&;]+)/gi;
// commands that only mention text (a commit message, a search pattern) are not checked for SQL or hard stops
const SEARCH = /^\s*(git|grep|egrep|rg|findstr|Select-String|sls|echo|Write-Host|Write-Output|code)\b/i;
const HARD_STOPS = [
  // -f alone or in a short-flag cluster (-uf); --force-with-lease and +branch
  // tested on the command with quoted text that holds a space removed (check), so a commit message may name one
  [/^\s*git\b[^|;&]*\spush\b.*(\s--force(-with-lease)?\b|\s-[a-z]*f[a-z]*\b|\s\+\S)/i, 'force-push'],
  // -v alone or in a cluster (-fv, -vf)
  [/\bdown\b.*(\s-[a-z]*v[a-z]*\b|\s--volumes\b)/i, 'deleting Docker volumes (down -v)'],
  [/\bdocker\s+(volume\s+(rm|prune)|system\s+prune)\b/i, 'deleting Docker volumes'],
  // only with docker or podman in the command, so a list or pattern that names compose and staging is text
  [/\b(?:docker|podman)(?:\.exe)?\b[^|;&]*\bcompose\b.*\b(prod|production|staging|hostinger|monitoring)\b|\b(?:docker|podman)-compose\b.*\b(prod|production|staging|hostinger|monitoring)\b/i, 'a production or staging compose file'],
  // run, not read: at the command position, alone or after a shell (`bash scripts/release.sh`, `./release.sh`)
  [/^(?:(?:bash|sh|zsh|source|\.)(?:\.exe)?\s+(?:-o\s+\S+\s+|-\S+\s+|<\s*)*)?["']?(?:\S*[\\/])?(release|rollback)\.sh\b/i, 'a release or rollback script'],
  // the command word after bareCmd (wrappers, VAR=, paths off): `wsl ssh host`, `Start-Process ssh`, `/usr/bin/ssh host`
  [/^(ssh|scp|sftp)(\.exe)?(["']?\s|$)/i, 'SSH to a server'],
];
// the workspace root (this file is <workspace>/.ai/hooks/guard.mjs), so personal/ is found from any working folder
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
// .env, .env.local, local.env, prod.env, .test.env; examples and templates are fine
// (after @ for curl -d @.env, < for cat <.env, : for git show HEAD:.env)
const SECRET = /(^|[\\/\s"'=:@,{<])(\.?[\w-]*\.env(\.[\w-]+)*)(?=$|[\s"';|&)])/i;
const EXAMPLE = /\.(example|sample|template|dist)\b/i;
// commands that read, write, copy, pack, load or stage a file they name (`. ./.env` and `source .env` load it into the shell)
// (jq and yq: the filter, '.env' or '.spec.env', is cut first, in check)
const READER = /^\s*(?:(cat|type|gc|Get-Content|Select-String|sls|grep|egrep|rg|findstr|less|more|head|tail|awk|sed|sort|diff|cut|nl|od|jq|yq|bat|vim?|nano|curl|wget|cp|copy|Copy-Item|mv|move|Move-Item|notepad|code|strings|xxd|Format-Hex|base64|source|tar|zip|7z|Compress-Archive|scp|tee|Set-Content|Add-Content|Out-File|dd)\b|\.(?=\s)|git\s+(?:add|show|cat-file)\b)/i;
// commands that overwrite, move, edit in place or delete a file they name
const WRITER = /^\s*(tee|Set-Content|Add-Content|Out-File|dd|cp|copy|Copy-Item|mv|move|Move-Item|rm|del|erase|rmdir|rd|ri|Remove-Item|Clear-Content|Clear-Item|Rename-Item|ren|New-Item|touch|sed|truncate|chmod|install|rsync|ln|patch|perl|curl|wget|icacls|attrib)(\.exe)?\b/i;
// the file a redirect writes (>, >>, >|, >&, 2>); quoted text is matched first and skipped, so a commit message may name one
const REDIRECT = /"[^"]*"|'[^']*'|\d?>[>|&]?\s*("[^"]*"|'[^']*'|[^\s;|&<>]+)/g;
// the file a < redirect reads, quoted text skipped the same way
const INPUT = /"[^"]*"|'[^']*'|<\s*("[^"]*"|'[^']*'|[^\s;|&<>]+)/g;

const SECRETS = new RegExp(SECRET.source, 'gi');
const isSecret = (text) => [...String(text).matchAll(SECRETS)].some((m) => !EXAMPLE.test(m[2]));
// words of a command with quotes removed, to test each one as a path
// the quoted message of a Git command (git commit -m "...", --message='...')
// only on subcommands whose -m takes a message (on show, log or diff -m is a flag and the quoted text is a path)
const GIT_MESSAGE = /(?<=^\s*git\b[^|;&]*\s(?:commit|tag|merge|stash|notes)\b[^|;&]*)\s(?:-[a-z]*m|--message)(?:=|\s+)(?:"[^"]*"|'[^']*')/gi;
const tokens = (s) => [...s.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);
const outside = (rel) => /^\.\.([\\/]|$)/.test(rel) || isAbsolute(rel);
// from each folder given: a subshell, `cd -` or popd can put the shell back where it started
const isPersonal = (path, cwd, root = ROOT, ...more) => [cwd, ...more].some((d) => {
  const rel = relative(root, resolve(d, plain(path))).replace(/\\/g, '/');
  return !outside(rel) && /^personal(\/|$)/i.test(rel);
});
// cheap pre-filter before hitting realpathSync on installed guard/hook/permission files
const HOOK_HINT = /(?:^|[\\/])(?:\.ai|\.kiro|\.copilot|\.claude)(?:[\\/]|$)|guard\.(?:mjs|json)|hook\.mjs|pre-commit|permissions\.yaml|settings\.json/i;
const PROTECTED_HOOK_MSG = 'installed guard and hook files are protected; edit AI-Setup/ and run node install.mjs instead';
const isProtectedHook = (path, cwd, root = ROOT, includeParent = false) => {
  const full = resolve(cwd, plain(path));
  if (!HOOK_HINT.test(String(path)) && !HOOK_HINT.test(full)) return false;
  const rel = relative(real(root), real(full)).replace(/\\/g, '/');
  if (!outside(rel) && (/^(\.ai\/hooks|\.kiro\/(hooks|agents))(\/|$)/i.test(rel) || (includeParent && /^(\.ai|\.kiro)$/i.test(rel)))) return true;
  const hrel = relative(real(homedir()), real(full)).replace(/\\/g, '/');
  return !outside(hrel) && /^(\.copilot\/hooks\/guard\.json|\.claude\/settings\.json|\.kiro\/settings\/permissions\.yaml)$/i.test(hrel);
};
// checks whether a shell writer stage mutates a protected hook path (skips read-only sed without -i and cp sources)
function writesProtectedHook(stage, cwd, root) {
  const m = WRITER.exec(stage);
  if (!m) return false;
  const cmd = m[1].toLowerCase();
  const words = tokens(stage).slice(1);
  // sed and perl without -i only read
  if ((cmd === 'sed' || cmd === 'perl') && !words.some((a) => /^(-[a-zA-Z]*i|--in-place)/i.test(a))) return false;
  // the value of a target flag, glued (-o.ai/x, --target-directory=x) or the next word (-t x)
  const flagged = words.flatMap((a, i) => /^(-[ot]|--output|--target-directory)$/.test(a) ? [words[i + 1] ?? ''] : (/^(-[ot]|--output=|--target-directory=)(?=[^-=])/.exec(a) ? [a.replace(/^(-[ot]|--output=|--target-directory=)/, '')] : []));
  // copy-like commands write only the last word (cp src dest) or the target flag; the others every word they name
  const targets = /^(cp|copy|copy-item|rsync|install|ln)$/.test(cmd)
    ? [...words.filter((a) => !/^-/.test(a)).slice(-1), ...flagged]
    : [...words, ...flagged];
  const includeParent = /^(rm|del|erase|rmdir|rd|ri|remove-item|mv|move|move-item|rename-item|ren)$/.test(cmd);
  return targets.some((t) => isProtectedHook(t.replace(/^[\w-]+[=:](?![\\/])/, ''), cwd, root, includeParent));
}

// the Obsidian vault of this device (.ai-device.json at the workspace root, read per call), or null
function vaultOf(root) {
  try {
    const v = JSON.parse(readFileSync(join(root, '.ai-device.json'), 'utf8'))?.vault;
    return typeof v === 'string' && isAbsolute(v) ? v : null;
  } catch { return null; }
}
const MDENC = 'encrypted .mdenc notes are never opened by the agent';
const isMdenc = (text) => String(text).split(/[\s,;<>()"'|=]+/).some((w) => /\.mdenc$/i.test(w));
const PERSONAL = "this reads or touches the Obsidian vault's Personal folder";
const WHOLE = "this reads the whole Obsidian vault, Personal folder included; search one folder, for example Learn, instead";
// the real path, so a short Windows name or a link is seen; for a file that does not exist yet, that of its nearest folder
// memoized: a long heredoc names the same folders many times, and a hook process lives for one call
// a path in a missing folder is missing too, so it costs no file-system call
const REAL = new Map(), MISSING = new Set();
const real = (p) => {
  if (REAL.has(p)) return REAL.get(p);
  const up = dirname(p);
  let r;
  if (up !== p && MISSING.has(up)) { r = join(real(up), basename(p)); MISSING.add(p); }
  else try { r = realpathSync.native(p); } catch { MISSING.add(p); r = up === p ? p : join(real(up), basename(p)); }
  REAL.set(p, r);
  return r;
};
// a path as the shell would see it: home folder, temp folder, file:, \\?\, Git Bash drive
const plain = (path) => String(path).replace(/^(~|\$HOME|\$\{HOME\}|\$env:USERPROFILE|\$\{env:USERPROFILE\}|\$USERPROFILE|%USERPROFILE%)(?=[\\/]|$)/i, () => homedir())
  .replace(/^(\$env:(TEMP|TMP)|\$\{env:(TEMP|TMP)\}|%(TEMP|TMP)%)(?=[\\/]|$)/i, () => tmpdir())
  .replace(/^file:\/+(?=[A-Za-z]:)/i, '').replace(/^[\\/]{2}[?.][\\/]/, '').replace(/^\/([A-Za-z])(?=\/|$)/, '$1:/');
// 'personal' for the vault's Personal folder (or a wildcard that can climb into it);
// 'whole' for the vault root or a wildcard in its first level; 'above' for a folder that holds the vault; 'in' for any
// other vault path; else null. Windows drops dots and spaces at the end of a folder name.
function vaultPart(path, cwd, vault) {
  const text = plain(path).replace(/([^\\/.])[. ]+(?=[\\/]|$)/g, '$1');
  const [fixed, ...wild] = text.split(/[*?{[]/);
  const full = resolve(cwd, fixed);
  const rel = relative(real(vault), real(full)).replace(/\\/g, '/');
  // after a wildcard, .. can climb back to any folder
  if (!outside(rel) && (/^personal($|[\/:])/i.test(rel) || wild.some((w) => /\.\.[\\/]/.test(w)))) return 'personal';
  if (!outside(rel) && (rel === '' || (wild.length && !rel.includes('/') && !/[\\/]$/.test(fixed)))) return 'whole';
  if (!outside(rel)) return 'in';
  const up = relative(real(full), real(vault));
  return up !== '' && !outside(up) ? 'above' : null;
}
// commands that walk a folder tree
const TREE = /(\s--?recurs(e|ive)\b|\s\/s(\s|$)|^\s*(find|rg|tree|tar|robocopy|xcopy|7z|zip|du|Compress-Archive)\b|^\s*git\b.*\sgrep\b)/i;
// a short flag cluster with r (-r, -rn, -R); a PowerShell -Word parameter such as -Pattern or -Raw is not one
const SHORT_R = /\s-(?![A-Z][a-z]{2})[a-zA-Z]*[rR][a-zA-Z]*(\s|$)/;
const CD = /^\s*(?:cd|chdir|pushd|sl|Set-Location|Push-Location)\s+(?:(?:\/d|-Path|-LiteralPath|--)\s+)*("[^"]*"|'[^']*'|[^\s)]+)/i;
const SEVERITY = { personal: 2, whole: 1 };
// the vault rule a shell command meets ('personal' or 'whole', the most severe), or null; follows cd, looks into
// bash -c and the like, and into lists and redirects
function vaultCommand(command, cwd, vault) {
  let dir = cwd, worst = null;
  const seen = (kind) => { if (kind && (SEVERITY[kind] ?? 0) > (SEVERITY[worst] ?? 0)) worst = kind; };
  for (const part of parts(command)) {
    const inner = part.replace(WRAPPERS, '');
    if (inner !== part) seen(vaultCommand(inner.replace(/["')}]\s*$/, ''), dir, vault));
    const walks = TREE.test(part) || SHORT_R.test(part);
    for (const t of tokens(part)) {
      // speed: a plain word (no separator, dot, wildcard or ~) is only checked by a command that walks a tree, where it can
      // name the vault folder or one above it
      if (!walks && !/[\\/.*?[{~]|personal/i.test(t)) continue;
      const value = t.replace(/^[\w-]+=/, '');
      const where = vaultPart(value, dir, vault);
      // a subshell, `cd -` or popd can put the shell back in the folder it started from
      if (dir !== cwd && vaultPart(value, cwd, vault) === 'personal') seen('personal');
      const wildcard = READER.test(part) && /[*?{[]/.test(t);
      const reads = t === value && (walks || wildcard);
      if (where === 'personal') seen(where);
      // a wildcard above the vault counts when a folder is named before it; '/{/p' is a search pattern
      if (reads && (where === 'whole' || ((where === 'above') && (walks || /[\w.][\\/][^*?{[]*[*?{[]/.test(t))))) seen('whole');
      // one token can hold several paths: a,b  >file  "gc path"
      for (const piece of t.split(/[\s,;<>()"'|=]+/).filter((x) => x && x !== t)) {
        const at = vaultPart(piece, dir, vault);
        if (at === 'personal') seen(at);
        if (at === 'whole' && reads) seen('whole');
      }
    }
    if (walks && dir !== cwd && ['whole', 'above'].includes(vaultPart('.', dir, vault))) seen('whole');
    const cd = CD.exec(inner);
    if (cd) dir = resolve(dir, plain(cd[1].replace(/^["']|["']$/g, '')));
  }
  return worst;
}

// split on && || ; and newlines outside quotes, so `-Q "SELECT 1; DELETE ..."` stays one command
function parts(command) {
  const out = [];
  let cur = '', quote = null;
  for (let i = 0; i < command.length; i++) {
    const c = command[i], two = command.slice(i, i + 2);
    if (quote) { if (c === quote) quote = null; cur += c; continue; }
    if (c === '"' || c === "'") { quote = c; cur += c; continue; }
    if (two === '&&' || two === '||') { out.push(cur); cur = ''; i++; continue; }
    // a lone & separates commands, except in redirections (2>&1, <&) and PowerShell's call operator at segment start
    if (c === '&' && command[i - 1] !== '&' && command[i - 1] !== '>' && command[i - 1] !== '<' && cur.trim() !== '') { out.push(cur); cur = ''; continue; }
    if (c === ';' || c === '\n') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  return [...out, cur];
}

// split one command on | outside quotes, so a commit message may hold one; with an unbalanced quote (don't, or a
// wrapper's leftover) on every |, so a stray apostrophe hides nothing
function pipes(part) {
  const out = [];
  let cur = '', quote = null;
  for (const c of part) {
    if (quote) { if (c === quote) quote = null; } else if (c === '"' || c === "'") quote = c;
    else if (c === '|') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  // an escaped quote (echo \" | ssh host \") is not one, so it falls back too
  return quote || /\\["']/.test(part) ? part.split('|') : [...out, cur];
}
// the command a wrapper runs (bash -lc "cd x && git push -f" -> cd x && git push -f) when it holds a list or pipe of
// its own, else null; the caller checks it as a whole command
function wrappedList(part) {
  const inner = unwrapped(part.replace(WRAPPERS, ''));
  return inner !== part && /&&|\|\||[;|\n]/.test(inner) ? inner : null;
}

// deny reason for a shell command, or null
export function check(command, cwd = process.cwd(), root = ROOT) {
  let dir = cwd;
  // each simple command on its own; a pipe keeps its parts together so `x | sqlcmd` is seen
  for (const part of parts(command)) {
    // $( ... ) and `...` run as commands of their own, also inside echo or an assignment
    // (not in single quotes, where the shell keeps them as text: git commit -m 'run `git push` later')
    for (const [, a, b] of part.replace(/'[^']*'/g, "''").matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) { const r = check(a ?? b, dir, root); if (r) return r; }
    const list = wrappedList(part);
    if (list) { const r = check(list, dir, root); if (r) return r; }
    // per pipe stage, so `echo y | ssh host` is seen; a stage that only prints or searches text is skipped (git is in
    // SEARCH for its messages, so the force-push check, which needs git first, always runs)
    const hard = pipes(part).flatMap((s) => {
      const u = bareCmd(s);
      // force-push: quoted text with a space is a message, other quotes the shell drops (git push "-f")
      const flags = u.replace(/"[^"]*\s[^"]*"|'[^']*\s[^']*'/g, '""').replace(/"([^"]*)"|'([^']*)'/g, '$1$2');
      return HARD_STOPS.filter(([re], i) => (i === 0 ? re.test(flags) : re.test(u) && !SEARCH.test(u)));
    })[0];
    if (hard) return `${hard[1]} is a hard stop`;
    // a stage that only prints or searches text (echo "npm publish", grep run_notebook.py) is not a run
    const userOnly = pipes(part).map(bareCmd).filter((u) => !SEARCH.test(u) && !PRINT.test(u)).flatMap((u) => USER_ONLY.filter(([re]) => re.test(u)))[0];
    if (userOnly) return `${userOnly[1]} is run by the user only`;
    if (pipes(part).some((s) => skipsHooks(bareCmd(s), part))) return 'skipping Git hooks (--no-verify, commit -n, core.hooksPath) turns off the secret scan';
    // code an interpreter runs inline: the strings inside it are checked as commands (os.system('git push -f')) and hook targets
    const bare = part.replace(WRAPPERS, '');
    if (INLINE.test(bare)) {
      for (const q of quotedDeep(bare)) {
        const r = check(q, dir, root);
        if (r) return r;
        // shortcut: inline interpreter code cannot reliably separate reads from writes, so any protected hook path is denied; relax if an agent needs inline hook reads.
        if (isProtectedHook(q, dir, root)) return PROTECTED_HOOK_MSG;
      }
    }
    // a program that only receives an env file (docker compose --env-file local.env) is fine; reading it is not
    // a glob counts when it can match a secret file name (cat *.env, .env.*, .en*)
    // URLs (https://dev.env.corp.com) and a jq/yq filter are not files
    if (pipes(part).some((s) => { const u = bareCmd(s).replace(/\b\w+:\/\/\S*/g, '').replace(/^(\s*[jy]q(?:\.exe)?(?:\s+-\S+)*)\s+("[^"]*"|'[^']*'|\S+)/i, '$1'); return READER.test(u) && (isSecret(u) || tokens(u).some((t) => /[*?[]/.test(t) && globMatchesSecret(t))); })) return 'secret files (.env and similar) are never opened by the agent';
    // also after a wrapper, whose quotes would hide the redirect: bash -c "echo x > .env"; < reads into any program
    if ([part, part.replace(WRAPPERS, '')].some((p) => [...p.matchAll(REDIRECT), ...p.matchAll(INPUT)].some((m) => m[1] && isSecret(m[1])))) return 'secret files (.env and similar) are never opened by the agent';
    if ([part, part.replace(WRAPPERS, '')].some((p) => [...p.matchAll(REDIRECT)].some((m) => m[1] && isProtectedHook(m[1].replace(/^["']|["']$/g, ''), dir, root)))) return PROTECTED_HOOK_MSG;
    if (pipes(part).some((s) => writesProtectedHook(bareCmd(s), dir, root))) return PROTECTED_HOOK_MSG;
    // from the folder a cd moved to, and ~ or $HOME as the shell reads them
    // a Git message (-m "personal/ stays private") is text, not a path
    if (tokens(part.replace(GIT_MESSAGE, ' ""')).some((t) => /personal/i.test(t) && isPersonal(t.replace(/^[\w-]+[=:](?![\\/])/, ''), dir, root, cwd))) return 'the personal/ folder is private';
    // a stage that only prints or commits text (echo, git commit -m) may name an .mdenc note; reading one may not
    if (pipes(part).some((s) => { const u = bareCmd(s); return (READER.test(u) || !SEARCH.test(u)) && isMdenc(u); })) return MDENC;
    const cd = CD.exec(bare);
    if (cd) dir = resolve(dir, plain(cd[1].replace(/^["']|["']$/g, '')));
    if (WRITE_TOOL.test(part) && !SEARCH.test(part)) return 'this tool writes to a database';
    if (DB_ADMIN.test(part) && !SEARCH.test(part) && !dbTarget(part)) return 'this tool changes a database server that is not local or DEV';
    const sql = sqlWrite(part, dir);
    if (sql && !dbTarget(part)) return `${sql}, on a server that is not local or DEV`;
  }
  return null;
}

// why a command may write a database through a client, or null; local and DEV servers ask, others deny (dbTarget)
function sqlWrite(part, dir) {
  if (!CLIENT.test(part)) return null;
  // a search or commit whose only | is quoted (grep "a\|sqlcmd") names a client as text
  if (SEARCH.test(part) && !/\|/.test(part.replace(/"[^"]*"|'[^']*'/g, ''))) return null;
  const stages = part.split('|');
  const clientAt = stages.findIndex((s) => CLIENT.test(s) && !SEARCH.test(s));
  if (clientAt < 0) return null; // only mentions a client (git commit -m, grep)
  if (clientAt > 0) return 'input piped into a database client';
  const cmd = stages[clientAt];
  if (/\$\(|`/.test(cmd)) return 'command substitution into a database client';
  if (/\bsource\b|\.read\b|\\i\b|\bsqlplus\b.*\s@\S/i.test(cmd)) return 'a script run from inside the client';
  if (/\bbcp\b[^|;&]*\s(in|format)\s/i.test(cmd)) return 'bcp in writes to a database';
  // query or script from a variable ($q, %Q%, @file): its text is set elsewhere and cannot be checked
  if (/\s(-Q|-q|-Query|-c|--command|-e|--execute|-i|-f|-InputFile|--file)[=\s]*["']?[$%@]/i.test(cmd)) return 'query text in a variable cannot be checked';
  // only the query text, so server names, paths and flags do not count
  const query = cmd.replace(/\s-(o|OutputFile)\s+("[^"]*"|'[^']*')/gi, ''); // output paths are not SQL
  const quoted = [...query.matchAll(/"([^"]*)"|'([^']*)'/g)].map((m) => m[1] ?? m[2]).join('\n');
  if (writesSql(quoted)) return 'the command contains writing SQL';
  for (const [, flagged, redirected] of cmd.matchAll(FILES)) {
    const raw = flagged ?? redirected;
    const file = resolve(dir, raw.replace(/^["']|["']$/g, ''));
    if (!existsSync(file)) return `cannot read the SQL script ${raw} to check it`;
    if (writesSql(readFileSync(file, 'utf8'))) return `the SQL script ${raw} contains writing SQL`;
  }
  return null;
}
// the servers a client command names: sqlcmd/bcp -S, psql/mysql -h, --host/--server/-ServerInstance/-SqlInstance,
// Server=/Data Source=/Host= in a connection string, the host of a URL
// a value runs to the next space and can list several servers (-SqlInstance a,'b')
const HOST_FLAG = /\s-[Sh]\s+((?:"[^"]*"|'[^']*'|[^\s;'"|])+)/g;
const HOST_NAMED = /(?:\s--?(?:host|hostaddr|server|ServerInstance|SqlInstance)[=\s]+|\b(?:Server|Data Source|Host|Hostaddr|Address|Addr)\s*=\s*|\b\w+:\/\/(?:[^@/\s"']*@)?)((?:"[^"]*"|'[^']*'|[^\s;'"/|)])+)/gi;
const LOCAL_DB = /^(localhost|127\.0\.0\.1|::1|\[::1\]|\.|\(local\)|\(localdb\)|host\.docker\.internal)$/i;
// shortcut: DEV is a `dev` part in the host name (dev-sql, sql.dev.x); add the project's DEV names if one has none
const DEV_DB = (h) => /(^|[.\-_])dev\d*([.\-_]|$)/i.test(h) && !/(prod|prd|stag|uat|live)/i.test(h);
// 'local' or 'dev' when every server a client command names is one, or none is named and the database is a file
// (sqlite3, duckdb) or in a container on this machine (docker exec); else null: unknown counts as PRODUCTION
function dbTarget(cmd) {
  const hosts = [...cmd.matchAll(HOST_FLAG), ...cmd.matchAll(HOST_NAMED)].flatMap((m) => m[1].split(','))
    .map((h) => h.trim().replace(/^["']|["']$/g, ''))
    .filter((h) => h && !/^-|^\d+$/.test(h)) // sqlcmd -h -1 is a header setting, a lone number a port
    .map((h) => h.replace(/^(tcp|np|lpc|admin):/i, '').replace(/:\d+$/, '').replace(/\\.*$/, ''));
  if (!hosts.length) return /\b(sqlite3|duckdb)\b|\bdocker(\.exe)?\s+(compose\s+)?exec\b/i.test(cmd) ? 'local' : null;
  if (hosts.every((h) => LOCAL_DB.test(h))) return 'local';
  return hosts.every((h) => LOCAL_DB.test(h) || DEV_DB(h)) ? 'dev' : null;
}

// {a,b} groups into separate globs; globMatchesSecret tests whether a file glob can match a secret file name
function expandBraces(s) {
  const m = /\{([^{}]*)\}/.exec(s);
  return m ? m[1].split(',').flatMap((o) => expandBraces(s.slice(0, m.index) + o + s.slice(m.index + m[0].length))) : [s];
}
function globMatchesSecret(glob) {
  const tail = glob.replace(/\\/g, '/').split('/').pop() ?? '';
  if (!tail || /^(\*+|\*\*)$/.test(tail) || EXAMPLE.test(tail)) return false;
  // [ab] is a glob class; a lone [ (grep "\[", rg "a[") is a plain character, as the shell reads it
  const build = (special) => new RegExp('^' + tail.replace(special, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$', 'i');
  let rx;
  try { rx = build(/[.+^$()|\\{}]/g); } catch { rx = build(/[.+^$()|\\{}[\]]/g); }
  return ['.env', 'local.env', 'prod.env', '.test.env', '.env.local'].some((name) => rx.test(name));
}
// the files a patch touches (Copilot apply_patch): *** Add/Update/Delete File: and *** Move to:
export function patchFiles(text) {
  return [...String(text).matchAll(/^\*\*\* (Add|Update|Delete) File: (.+)$|^\*\*\* Move to: (.+)$/gm)]
    .map((m) => ({ op: m[1]?.toLowerCase() ?? 'add', path: (m[2] ?? m[3]).trim() }));
}
// file tools: every argument whose name is a path (Claude file_path, Kiro path/paths, Copilot path), also nested
// (Kiro CLI batch reads send {operations: [{path}]}), and the files named in a patch
function pathArgs(value, key = '', isContentGrep = false, queryIsGlob = false) {
  if (typeof value === 'string' && /^\*\*\* Begin Patch/m.test(value)) return patchFiles(value).map((f) => f.path);
  if (typeof value === 'string' && (/^(glob|includePattern)$/i.test(key) || (queryIsGlob && key === 'query') || (/pattern/i.test(key) && !isContentGrep))) {
    // a glob is not a file, but one rooted in personal/ still lists it, and one that can match .env is a secret read
    return expandBraces(value).flatMap((v) => [
      ...(/personal/i.test(v) ? [v.split(/[*?[{]/)[0]] : []),
      ...(globMatchesSecret(v) ? ['.env'] : []),
      v.replace(/[*?[\]]+/g, '').replace(/\.+$/, ''),
    ]);
  }
  if (typeof value === 'string' && /pattern/i.test(key)) return []; // a content regex, not a path
  if (typeof value === 'string') return /path|file|target|dir/i.test(key) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap((v) => pathArgs(v, key, isContentGrep, queryIsGlob));
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([k, v]) => pathArgs(v, k, isContentGrep, queryIsGlob));
  return [];
}
const CONTENT_GREP = /(^|_)(grep|rg|grep_search|grepSearch|findTextInFiles)$/i;
const GLOB_QUERY = /(^|_)(file_search|fileSearch|findFiles|glob)$/i;
// the paths and globs a file tool call names; a content search's text is not one
const filePaths = (args, toolName = '') => pathArgs(args ?? {}, '', CONTENT_GREP.test(String(toolName)), GLOB_QUERY.test(String(toolName)));
const SEARCH_TOOL = /(^|_)(grep|rg|glob|grep_search|file_search|grepSearch|fileSearch|findTextInFiles|findFiles|semantic_search|list_dir)$/i;
// the vault rule a file tool call meets ('personal' or 'whole'), or null
function vaultPaths(args, cwd, root, toolName) {
  const vault = vaultOf(root);
  if (!vault) return null;
  const search = SEARCH_TOOL.test(String(toolName));
  // a search's globs are checked as typed, from the folder it searches: their wildcards are cut out of filePaths
  const globs = search ? Object.entries(args ?? {}).filter(([k, v]) => typeof v === 'string' && (/^(glob|includePattern)$/i.test(k) || (/^(pattern|query)$/i.test(k) && !CONTENT_GREP.test(toolName))))
    .flatMap(([, v]) => expandBraces(v).map((g) => resolve(cwd, String(args.path ?? '.'), g.replace(/^\/([A-Za-z])\//, '$1:/')))) : [];
  const paths = [...filePaths(args, toolName), ...globs];
  let worst = null;
  for (const p of search && !paths.length ? ['.'] : paths) {
    let where = vaultPart(p, cwd, vault);
    if (search && (where === 'whole' || where === 'above')) where = 'whole';
    if ((SEVERITY[where] ?? 0) > (SEVERITY[worst] ?? 0)) worst = where;
  }
  return worst;
}
const WRITE_FILE_TOOL = /(edit|write|create|replace|insert|delete|remove|rename|move|patch|append)/i;
// deny reason for a file tool call, or null
export function checkPaths(args, cwd = process.cwd(), root = ROOT, toolName = '') {
  const writes = WRITE_FILE_TOOL.test(String(toolName));
  for (const p of filePaths(args, toolName)) {
    if (isSecret(p)) return 'secret files (.env and similar) are never opened by the agent';
    if (isPersonal(p, cwd, root)) return 'the personal/ folder is private';
    if (/\.mdenc$/i.test(p)) return MDENC;
    if (writes && isProtectedHook(p, cwd, root)) return PROTECTED_HOOK_MSG;
  }
  return null;
}

// MCP tools that are hard stops by name
export function checkToolHardStop(toolName = '') {
  const t = String(toolName);
  if (/(^|__|_)hostinger[-_\w]*?(execute|multi[-_]execute|execute_site_tool)$/i.test(t) || /executeDestructive$/i.test(t)) return 'this MCP tool is a hard stop';
  // Hostinger hosts production: anything but a read
  return /^mcp_.*hostinger/i.test(t) && !/(get|list|show|search|describe|check)/i.test(t) ? 'a Hostinger change reaches production, a hard stop' : null;
}

// also `env [-i] [-u NAME]` and `NAME=value` prefixes, so `env git push -f` and `GIT_TRACE=1 git push` are seen
// also the prefixes that run the next word as a command (command, nohup, time, timeout 5, xargs -0, eval, iex, Start-Process)
// and the shell keywords before one (if, then, do, ...)
const WRAPPERS = /^\s*(?:&\s*|[({]\s*|(?:cmd(?:\.exe)?\s+\/[ck]|(?:bash|sh|zsh)(?:\.exe)?\s+-l?c|(?:powershell|pwsh)(?:\.exe)?\s+(?:-\w+\s+)*-c(?:o(?:m(?:m(?:a(?:n(?:d)?)?)?)?)?)?|wsl(?:\.exe)?(?:\s+-d\s+\S+)?|sudo|exec|env(?:\s+(?:-u\s+\S+|-\w+))*|command|builtin|nohup|time|nice(?:\s+-n\s+\S+)?|timeout(?:\s+-\S+)*\s+\S+|xargs(?:\s+-\w+)*|eval|iex|Invoke-Expression|Start-Process(?:\s+-FilePath)?|if|then|else|elif|do|while|until|!|[A-Za-z_]\w*=(?:"[^"]*"|'[^']*'|[^\s"']*))\s+["']?)*/i;
// the command word as the shell runs it: wrappers off, a leading \ (it skips aliases) off, quotes and a folder path around
// the program off, so `\git`, `/usr/bin/ssh` and `& 'C:\...\ssh.exe'` read as git and ssh
function bareCmd(s) {
  let u = s, prev;
  do {
    prev = u;
    u = u.replace(WRAPPERS, '').replace(/^\\(?=\w)/, '').replace(/^(["'])([^"']*)\1/, (_, q, p) => p.split(/[\\/]/).pop())
      .replace(/^(?:[A-Za-z]:)?[^\s"'|]*[\\/](?=[\w.-]+["']?(\s|$))/, '');
  } while (u !== prev);
  return u;
}
const PRINT = /^\s*(grep|egrep|rg|findstr|Select-String|sls|echo|Write-Host|Write-Output)\b/i;
// interpreters running code given inline (python -c, node -e, perl -e, ...)
// a flag cluster counts too (node -pe, python -Bc)
const INLINE = /^\s*(python[\d.]*|py|node|deno|bun|perl|ruby|php)(\.exe)?\b[^|]*?\s(-[a-z]*[cepr]|--eval)(\s|$)/i;
// the strings in a command, and the strings inside those: the inline code, then the commands it runs
const quoted = (s) => [...String(s).matchAll(/"([^"]*)"|'([^']*)'/g)].map((m) => m[1] ?? m[2]);
const quotedDeep = (s) => { const one = quoted(s); return [...one, ...one.flatMap(quoted)]; };
// git, its global options (those with a value first, then any --flag[=x] or -X such as -P), the subcommand and the rest
const GIT = /^\s*git(?:\.exe)?((?:\s+(?:-C\s+(?:"[^"]+"|'[^']+'|\S+)|-c\s+\S+|--(?:git-dir|work-tree|namespace|exec-path|config-env|super-prefix)[=\s]\S+|--[\w-]+(?:=\S+)?|-[A-Za-z]))*)\s+([\w-]+)(.*)$/i;
// local Git that discards uncommitted work, which Git cannot bring back; history changes (rebase, tag -d) run, because the
// reflog undoes them and publishing a rewrite needs a force-push (a hard stop)
const GIT_DISCARD = {
  reset: (r) => /\s--(hard|merge|keep)\b/.test(r),
  clean: (r) => !/\s(-n|--dry-run)\b/.test(r),
  restore: (r) => !/\s(--staged|-S)\b/.test(r) || /\s(--worktree|-W)\b/.test(r),
  checkout: (r) => /\s(--|-f|--force|\.)(?=\s|$)/.test(r),
  switch: (r) => /\s(-f|--force|--discard-changes)\b/.test(r),
  stash: (r) => /^\s+(drop|clear)\b/.test(r),
  worktree: (r) => /^\s+remove\b.*\s(-f|--force)\b/.test(r),
};
// Git that skips the hooks, and so the secret scan: --no-verify (or a prefix Git accepts), commit -n, core.hooksPath for
// one command (-c) or written to a config, an alias that skips them, Git config swapped by environment variables; quoted
// text (a commit message) does not count, a read of core.hooksPath runs
const NO_VERIFY = /\s--no-v(?:e(?:r(?:i(?:fy?)?)?)?)?(?=[\s="']|$)/;
const SKIP_ALIAS = /\balias\.[\w.-]+[=\s]*["']?[^"']*?(--no-veri|[\s"'=]commit\b[^"']*\s-[a-zA-Z]*n[a-zA-Z]*(?=\s|$|["']))/i;
function skipsHooks(stage, part = stage) {
  if (/\bgit\b/i.test(part) && /(^|\s)GIT_CONFIG_(GLOBAL|SYSTEM|NOSYSTEM|COUNT|PARAMETERS)=/.test(part)) return true;
  if (!/^\s*git(\.exe)?\s/i.test(stage)) return false;
  if (/\s-c\s*["']?core\.hooksPath\b/i.test(stage) || SKIP_ALIAS.test(stage)) return true;
  const m = GIT.exec(stage.replace(/"[^"]*"|'[^']*'/g, '""'));
  if (!m) return false;
  const sub = m[2].toLowerCase(), rest = m[3];
  if (NO_VERIFY.test(rest)) return true;
  if (sub === 'commit' && /\s-[a-zA-Z]*n[a-zA-Z]*(?=\s|$)/.test(rest)) return true;
  return sub === 'config' && /\bcore\.hooksPath\b/i.test(rest) && !/\s--(get|get-all|get-regexp|list|show-origin)\b/.test(rest)
    && !/^(\s+--(global|local|system))?\s+core\.hooksPath\s*$/i.test(rest);
}
function gitAsk(stage) {
  const m = GIT.exec(stage);
  if (!m) return null;
  const sub = m[2].toLowerCase(), rest = m[3];
  // `git -c alias.p=push p -f`: an alias set on the command line can stand for any command
  if (/(^|\s)-c\s+["']?alias\./i.test(m[1])) return 'a git alias set on the command line can run anything and requires approval';
  if (sub === 'push') return 'git push publishes commits and requires approval';
  // shortcut: an alias the user set earlier (git p = push) is not seen; only writing a new one asks
  if (sub === 'config' && /\balias\./i.test(rest) && !/\s--(get|get-all|get-regexp|list)\b/.test(rest)) return 'a git alias can run anything and requires approval';
  if (sub === 'branch' && /\s(-[a-zA-Z]*[dD][a-zA-Z]*|--delete)(?=\s|$)/.test(rest)) return 'deleting a branch requires approval';
  return GIT_DISCARD[sub]?.(rest) ? `git ${sub} can discard uncommitted work and requires approval` : null;
}

const DELETE_CMD = /^\s*(rm|del|erase|rmdir|rd|ri|unlink|shred|Remove-Item|Clear-Content|Clear-Item)(\.exe)?(\s|$)/i;
// deletes that are not the first word: PowerShell blocks, xargs rm, find -delete; their targets are not known here
const DELETE_ANY = /\b(Remove-Item|Clear-Content|Clear-Item)\b|\bxargs\b.*\b(rm|del|rmdir)\b|\bfind\b.*\s-delete\b/i;
// an interpreter with no script or inline code reads its code from the pipe
const STDIN_CODE = /^\s*(python[\d.]*|py|node|deno|bun|perl|ruby|php|pwsh|powershell)(\.exe)?(\s+-\S*)*\s*$/i;
const DELETE_INLINE = /\b(rmSync|rmdirSync|unlinkSync|fs\.rm|promises\.rm|shutil\.rmtree|os\.(remove|unlink|rmdir))\b|\.unlink\s*\(|\[(?:System\.)?IO\.(?:File|Directory)\]::Delete/i;
const inTemp = (p) => { const r = relative(real(tmpdir()), real(p)); return r !== '' && !outside(r); };
// a delete asks unless every path is in the temp folder (and not in the workspace)
function deleteTargetsAsk(targets, cwd, root) {
  for (const t of targets) {
    const full = resolve(cwd, plain(t));
    if (!outside(relative(real(root), real(full)))) return 'deleting files requires approval';
    if (!inTemp(full)) return 'deleting files outside the workspace requires approval';
  }
  return null;
}
// a stage without the closer a wrapper left behind: `(cd x && rm y)`, `bash -c "rm y"`; a quote is cut only when unbalanced,
// so `rm "C:\a b\c.md"` keeps its quoted path
function unwrapped(stage) {
  const s = stage.replace(/[)}]\s*$/, '');
  const q = /(["'])\s*$/.exec(s)?.[1];
  return q && (s.split(q).length - 1) % 2 === 1 ? s.replace(/["']\s*$/, '') : s;
}
function deleteAsk(stage, cwd, root) {
  const words = tokens(unwrapped(stage)).slice(1);
  const targets = [];
  for (let i = 0; i < words.length; i++) {
    if (/^-(Filter|Include|Exclude)$/i.test(words[i])) { i++; continue; }
    if (!/^-/.test(words[i]) && !/^\/[a-z]$/i.test(words[i])) targets.push(words[i]);
  }
  if (!targets.length || targets.some((t) => /[$%`{]/.test(plain(t)))) return 'deleting files whose path is set elsewhere requires approval';
  return deleteTargetsAsk(targets, cwd, root);
}

// run by the user only (denied): rare for an agent, and each can reach shared or production systems
const USER_ONLY = [
  [/\b(run_notebook\.py|seed_lake\.py|copy-from-dev\.ps1)\b|\bdev\.ps1\b.*\b(Notebook|Lake)\b/i, 'running data loaders or notebooks'],
  // flags before the subcommand (pnpm -r publish, npm -w p publish); `publish-docs` is another script and runs
  [/^\s*(?:(?:npm|pnpm|yarn|twine|poetry|uv|cargo)(?:\s+-{1,2}[\w-]+(?:[=\s][^\s-]\S*)?)*\s+publish(?=\s|$)|twine\s+upload\b|docker\s+(?:image\s+)?push\b|docker\s+buildx\s+build\b.*\s--push\b|dotnet\s+nuget\s+push\b)/i, 'publishing'],
  // cloud CLIs can reach any environment, so even their reads count (unknown environment = PRODUCTION)
  [/^\s*(az|kubectl|helm|terraform)(\.exe)?(\s|$)/i, 'a cloud CLI'],
  // gh that cannot be undone from a PR page; PRs, issues and comments run
  [/^\s*gh(\.exe)?\s+(pr\s+merge|repo\s+(delete|archive|rename)|release\s+(create|delete|edit|upload)|api\s.*(-X|--method)[\s=]*["']?DELETE)\b/i, 'a gh merge, repo delete or release'],
];

// one shell command; `$( ... )` inside it is checked as its own command
function shellAsk(command, cwd, root) {
  let dir = cwd;
  for (const part of parts(command)) {
    for (const [, a, b] of part.replace(/'[^']*'/g, "''").matchAll(/\$\(([^()]*)\)|`([^`]*)`/g)) {
      const r = shellAsk(a ?? b, dir, root);
      if (r) return r;
    }
    const list = wrappedList(part);
    if (list) { const r = shellAsk(list, dir, root); if (r) return r; }
    // text piped into a bare shell runs as commands nobody can read here: echo "git push -f" | sh, curl x | bash
    if (pipes(part).slice(1).some((s) => /^(sh|bash|zsh|pwsh|powershell|cmd)(\.exe)?(\s+(-\S*|\/\w+))*\s*$/i.test(bareCmd(s).trim()))) return 'text piped into a shell runs as commands and requires approval';
    // check() has already denied writing SQL on any other server
    if (DB_ADMIN.test(part) && !SEARCH.test(part)) return `this tool changes a ${dbTarget(part) === 'local' ? 'local' : 'DEV'} database server and requires approval`;
    const sql = sqlWrite(part, dir);
    if (sql && dbTarget(part)) return `${sql}, on a ${dbTarget(part) === 'local' ? 'local' : 'DEV'} database, and requires approval`;
    const cd = CD.exec(part.replace(WRAPPERS, ''));
    if (cd) dir = resolve(dir, plain(cd[1].replace(/^["']|["']$/g, '')));
    for (const s of pipes(part)) {
      const stage = s.replace(WRAPPERS, '');
      if (PRINT.test(stage)) continue;
      if (INLINE.test(stage)) for (const q of quotedDeep(stage)) { const r = shellAsk(q, dir, root); if (r) return r; }
      const git = gitAsk(stage);
      if (git) return git;
      if (DELETE_CMD.test(bareCmd(s))) { const d = deleteAsk(bareCmd(s), dir, root); if (d) return d; }
      else if (DELETE_ANY.test(stage)) return 'deleting files through a pipe or block requires approval';
      // the stage's own code: its quoted text is a message or a search pattern (inline code was checked above), except
      // when the command pipes text or a here-string into an interpreter (echo "fs.rmSync('x')" | node, python <<< "...")
      const code = /<</.test(part) || pipes(part).some((p) => STDIN_CODE.test(bareCmd(p))) ? part : stage.replace(/"[^"]*"|'[^']*'/g, '""');
      if (DELETE_INLINE.test(code)) return 'deleting files from inline code requires approval';
    }
  }
  return null;
}

// MCP tools that delete; other writes (Confluence, Jira) run: the skills show a draft first and page history undoes them.
// Case-sensitive so camelCase boundaries ([a-z] -> [A-Z]) work: deletePage, delete_run
const DESTRUCTIVE_MCP = /(?:^|_|-|[a-z])(delete|Delete|remove|Remove|drop|Drop|destroy|Destroy|purge|Purge|trash|Trash)(?:$|_|-|[A-Z])/;
// MCP tools that send mail or messages to other people (Gmail send and forward, chat messages); drafts and labels run
const SEND_MCP = /(?:^|_|-|[a-z])(send|Send|forward|Forward)(?:$|_|-|[A-Z])/;
// file tools that delete what they name
const DELETE_TOOL = /(^|_)(delete|delete_file|deleteFile|remove_file|fs_delete)$/i;

// ask reason for a call, or null
export function checkAsk(command, args = {}, cwd = process.cwd(), root = ROOT, toolName = '') {
  if (typeof command === 'string') {
    const r = shellAsk(command, cwd, root);
    if (r) return r;
    const vault = vaultOf(root);
    const v = vault && vaultCommand(command, cwd, vault);
    if (v === 'personal') return PERSONAL;
    if (v === 'whole') return WHOLE;
  }
  const name = String(toolName);
  const patchDeletes = Object.values(args ?? {}).filter((v) => typeof v === 'string').flatMap(patchFiles).filter((f) => f.op === 'delete').map((f) => f.path);
  const deletes = [...patchDeletes, ...(DELETE_TOOL.test(name) ? filePaths(args, name) : [])];
  if (deletes.length) { const d = deleteTargetsAsk(deletes, cwd, root); if (d) return d; }
  const v = vaultPaths(args, cwd, root, name);
  if (v === 'personal') return PERSONAL;
  if (v === 'whole') return WHOLE;
  if (/^mcp_/i.test(name) && DESTRUCTIVE_MCP.test(name)) return 'a deleting MCP tool requires approval';
  if (/^mcp_/i.test(name) && SEND_MCP.test(name)) return 'an MCP tool that sends mail or messages requires approval';
  return null;
}

// The shell commands each tool's own approval rules ask about, over an approve-all rule (install.mjs writes them):
// Copilot's chat.tools.terminal.autoApprove `false` rules (a JavaScript regex per subcommand) and Kiro's shell `ask`
// rules (globs, * only). A guard ask is left to that prompt only when one of these matches; the loaders block any other.
// Wider than the guard on purpose (Copilot also asks before a temp delete), never narrower.
const GIT_RUNS = String.raw`(?:^|[;&|("'])\s*git(?:\.exe)?(?:\s+(?:-C\s+\S+|-c\s+\S+|--?[\w-]+(?:=\S+)?))*\s+`;
export const COPILOT_ASK = [
  `${GIT_RUNS}push\\b`,
  `${GIT_RUNS}branch\\b.*\\s(-[a-zA-Z]*[dD][a-zA-Z]*|--delete)(\\s|$)`,
  `${GIT_RUNS}(reset\\b.*\\s--(hard|merge|keep)\\b|clean\\b|restore\\b|checkout\\b.*\\s(--|-f|--force|\\.)(\\s|$)|switch\\b.*\\s(-f|--force|--discard-changes)\\b|stash\\s+(drop|clear)\\b|worktree\\s+remove\\b|config\\b.*\\balias\\.)`,
  String.raw`(^|[\s;&|("'{\\\x2f])(rm|rmdir|del|erase|rd|ri|unlink|shred|Remove-Item|Clear-Content|Clear-Item)(\.exe)?(\s|$|["')}])`,
  String.raw`(^|[\s;&|(])find\b.*\s-delete\b`,
  String.raw`\b(sqlcmd|osql|isql|bcp|psql|pgcli|mysql|mysqlsh|mariadb|sqlite3|duckdb|usql|mssql-cli|sqlplus|mongosh|Invoke-Sqlcmd|Invoke-DbaQuery)\b[\s\S]*(\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|DROP|CREATE|ALTER|EXEC|EXECUTE|GRANT|REVOKE|INTO|CALL|COPY|VACUUM|KILL|SHUTDOWN|PRAGMA|RENAME|LOCK|ENABLE|DISABLE|setval|pg_terminate_backend|dblink_exec|xp_cmdshell|(insert|update|delete|replace)(One|Many))\b|\\copy\b)`,
  String.raw`\bsqlplus\b.*\s@\S`,
  String.raw`(^|[\s;&|(])(dropdb|createdb|mysqladmin)(\.exe)?\s`,
].map((source) => new RegExp(source, 'i'));
export const KIRO_ASK = ['*git push*', '*git -C * push*', '*git branch -d*', '*git branch -D*', '*git branch --delete*',
  '*git reset --hard*', '*git reset --merge*', '*git reset --keep*', '*git clean *', '*git restore *', '*git checkout -- *', '*git checkout -f*',
  '*git checkout --force*', '*git checkout .*', '*git switch -f*', '*git switch --force*', '*git switch --discard-changes*', '*git stash drop*',
  '*git stash clear*', '*git worktree remove*', '*git config*alias.*',
  'rm *', '* rm *', '*/rm *','rmdir *', '* rmdir *', 'del *', '* del *', 'erase *', 'rd *', 'ri *', 'unlink *', '* unlink *', 'shred *', '* shred *',
  '*Remove-Item*', '*Clear-Content*', '*Clear-Item*', '* -delete*'];
// Kiro's glob as a regex: * is any text, case kept (a case Kiro might not match counts as not covered)
const KIRO_RE = KIRO_ASK.map((g) => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[\\s\\S]*')}$`));
// whether the tool's own rules prompt for this shell command ('copilot' or 'kiro'); Kiro matches the whole command,
// Copilot each subcommand
export function nativeAsk(tool, command) {
  if (typeof command !== 'string') return false;
  if (tool === 'kiro') return KIRO_RE.some((re) => re.test(command));
  return parts(command).flatMap((p) => p.split('|')).some((sub) => COPILOT_ASK.some((re) => re.test(sub)));
}

// the shell command of a hook payload, or undefined
export function commandOf(input) {
  let args = input?.tool_input ?? input?.toolArgs ?? {};
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = { command: args }; } }
  return args?.command ?? args?.commandLine;
}

// The decision for one hook payload (Claude Code and Kiro: tool_name/tool_input; Copilot: toolName/toolArgs, a JSON string).
export function decide(input, root = ROOT) {
  let args = input?.tool_input ?? input?.toolArgs ?? {};
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { args = { command: args }; } }
  const cwd = input?.cwd ?? process.cwd();
  const command = commandOf(input);
  const toolName = input?.tool_name ?? input?.toolName ?? '';
  const deny = checkToolHardStop(toolName) ?? (typeof command === 'string' ? check(command, cwd, root) : null) ?? checkPaths(args, cwd, root, toolName);
  if (deny) return { decision: 'deny', reason: `Blocked: ${deny}. Give the user the command or query to run instead.` };
  const ask = checkAsk(command, args, cwd, root, toolName);
  // a vault-wide read is blocked, not asked: the agent retries on one folder and the user sees no prompt
  if (ask === WHOLE) return { decision: 'deny', reason: `Blocked: ${WHOLE}.` };
  return ask ? { decision: 'ask', reason: `Confirm: ${ask}.` } : { decision: null, reason: '' };
}

// stdin of a hook as JSON, or null when it is empty (no tool call: nothing to check). A failed read or text that is not
// JSON throws, so the loader blocks the call instead of letting it through; a leading BOM is dropped.
export function readInput() {
  const text = readFileSync(0, 'utf8').replace(/^﻿/, '');
  return text.trim() ? JSON.parse(text) : null;
}
