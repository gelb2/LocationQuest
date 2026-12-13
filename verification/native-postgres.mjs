import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, join } from 'node:path';

const brewBins = ['/opt/homebrew/bin', '/usr/local/bin'];
// The production Neon's major version, as verification/check-postgres.py uses.
const pgMajor = process.env.LOCATIONQUEST_PG_MAJOR ?? '18';
const pgBins = ['/opt/homebrew', '/usr/local'].map(prefix => `${prefix}/opt/postgresql@${pgMajor}/bin`);
const systemReadRoots = ['/System/Library', '/usr/lib', '/usr/share', '/private/var/db/timezone'];
// PostgreSQL 18 reads its share files through Homebrew's linked share/postgresql@18 folder.
const brewReadRoots = ['/opt/homebrew', '/usr/local'].flatMap(prefix =>
  ['Cellar', 'opt', 'lib', 'Frameworks', `share/postgresql@${pgMajor}`].map(name => join(prefix, name)));
const shells = ['/bin/sh', '/bin/bash'];
const systemFiles = ['/', '/dev/null', '/dev/urandom', '/dev/random', '/private/etc/passwd',
  '/private/etc/group', '/private/etc/localtime', ...shells];

function available(candidates, label) {
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK);
      return realpathSync(candidate);
    } catch (error) {
      if (!['ENOENT', 'EACCES', 'ENOTDIR'].includes(error.code)) throw error;
    }
  }
  throw new Error(`macOS에 설치된 ${label}을 찾을 수 없습니다.`);
}

export function nativePostgresCommand(scratch) {
  if (process.platform !== 'darwin') throw new Error('ADR-001 · 맥미니 macOS에서 후보를 검사하세요.');
  const root = realpathSync(scratch);
  const pythonLauncher = available([...brewBins.map(path => join(path, 'python3')), '/usr/bin/python3'], 'Python 3');
  const pythonApp = join(dirname(pythonLauncher), '../Resources/Python.app/Contents/MacOS/Python');
  const python = existsSync(pythonApp) ? realpathSync(pythonApp) : pythonLauncher;
  const pgBin = dirname(available(pgBins.map(path => join(path, 'initdb')), `PostgreSQL ${pgMajor}`));
  const postgres = ['initdb', 'postgres', 'pg_ctl', 'psql'].map(name => realpathSync(join(pgBin, name)));
  // Only paths owned by this attempt and installed runtimes are visible to the verifier.
  const allow = (operation, kind, paths) => `(allow ${operation} ${paths.map(path =>
    `(${kind} ${JSON.stringify(path)})`).join(' ')})`;
  const unix = `unix-socket (subpath ${JSON.stringify(root)})`;
  const policy = [
    '(version 1)', '(deny default)', '(allow process-fork)', '(allow sysctl-read)',
    '(allow file-read-metadata)',
    '(allow mach-lookup (global-name "com.apple.system.opendirectoryd.libinfo"))',
    '(allow ipc-sysv-shm ipc-sysv-sem)',
    '(allow signal process-info-pidinfo (target same-sandbox))',
    allow('process-exec', 'literal', [python, ...postgres, ...shells]),
    allow('file-read*', 'subpath', [root, ...systemReadRoots, ...brewReadRoots]),
    allow('file-read*', 'literal', [python, ...systemFiles]),
    allow('file-write*', 'subpath', [root]),
    allow('file-write*', 'literal', ['/dev/null']),
    `(allow network-bind (local ${unix}))`,
    `(allow network-inbound (local ${unix}))`,
    `(allow network-outbound (remote ${unix}))`,
  ].join('\n');
  const env = {
    PATH: [pgBin, '/usr/bin', '/bin'].join(':'),
    HOME: root,
    TMPDIR: root,
    LOCATIONQUEST_TEST_DB_ROOT: root,
    LOCATIONQUEST_PG_MAJOR: pgMajor,
    LANG: 'C',
    LC_ALL: 'C',
    PYTHONDONTWRITEBYTECODE: '1',
  };
  return { program: '/usr/bin/sandbox-exec', args: ['-p', policy, python, '-E'], env };
}

/**
 * Stops every PostgreSQL that a run left in its own folder (the pg folder of each lq-db- folder in it, check-postgres.py's databases) by its data
 * path, never by name or port. Returns those still running, with PID and path: their folder must stay.
 * [검사 DB 정리](../INFRASTRUCTURE-MIGRATION-CANON.md#검사-db-정리)
 */
export function stopOwnedDatabases(scratch) {
  const pgCtl = join(dirname(available(pgBins.map(path => join(path, 'initdb')), `PostgreSQL ${pgMajor}`)), 'pg_ctl');
  const left = [];
  for (const name of existsSync(scratch) ? readdirSync(scratch) : []) {
    const data = join(scratch, name, 'pg');
    if (!name.startsWith('lq-db-') || !existsSync(join(data, 'postmaster.pid'))) continue;
    for (const mode of ['fast', 'immediate']) {
      if (!existsSync(join(data, 'postmaster.pid'))) break;
      spawnSync(pgCtl, ['-D', data, '-m', mode, '-w', '-t', '20', 'stop'], { stdio: 'ignore', timeout: 30_000 });
    }
    const status = spawnSync(pgCtl, ['-D', data, 'status'], { stdio: 'ignore', timeout: 10_000 }).status;
    if (status !== 3 && status !== 4) {
      const pid = existsSync(join(data, 'postmaster.pid')) ? readFileSync(join(data, 'postmaster.pid'), 'utf8').split('\n')[0] : '?';
      left.push({ pid, data });
    }
  }
  return left;
}

/**
 * Removes this user's SysV shared memory segments that nothing is attached to and whose creator has ended, as check-postgres.py's
 * remove_orphan_segments does outside the sandbox. A PostgreSQL killed with SIGKILL leaves its segments; this Mac allows 32.
 * Returns the IDs removed.
 */
export function removeOrphanSegments() {
  const listed = spawnSync('ipcs', ['-m', '-o', '-p'], { encoding: 'utf8', timeout: 10_000 }).stdout ?? '';
  const user = userInfo().username, removed = [];
  for (const line of listed.split('\n')) {
    const [type, id, , , owner, , attached, creator] = line.trim().split(/\s+/u);
    if (type !== 'm' || owner !== user || attached !== '0') continue;
    try {
      process.kill(Number(creator), 0);
      continue;
    } catch (error) {
      if (error.code !== 'ESRCH') continue;
    }
    if (spawnSync('ipcrm', ['-m', id], { stdio: 'ignore', timeout: 10_000 }).status === 0) removed.push(id);
  }
  return removed;
}

/** The PostgreSQL build the checks run on: its initdb's real path (Homebrew keeps one folder per version) and version line. */
export function postgresVersion() {
  const initdb = available(pgBins.map(path => join(path, 'initdb')), `PostgreSQL ${pgMajor}`);
  return initdb + ' ' + (spawnSync(initdb, ['--version'], { encoding: 'utf8', timeout: 10_000 }).stdout ?? '').trim();
}

/** The path of one of the PostgreSQL tools the checks use (initdb, pg_ctl, …). */
export function postgresTool(name) {
  return join(dirname(available(pgBins.map(path => join(path, 'initdb')), `PostgreSQL ${pgMajor}`)), name);
}
