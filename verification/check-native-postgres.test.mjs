import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { nativePostgresCommand } from './native-postgres.mjs';

test('macOS 후보 프로세스는 시도 디렉터리 밖의 파일·소켓·호스트 비밀을 접근할 수 없다', async () => {
  const outside = mkdtempSync('/private/tmp/lq-sandbox-test-');
  const marker = join(outside, 'outside.txt');
  writeFileSync(marker, 'outside marker');
  const scratch = mkdtempSync('/private/tmp/lq-verify-');
  const tcp = createServer();
  const unix = createServer();
  const socket = join(outside, 'outside.sock');
  try {
    await Promise.all([
      new Promise((resolve, reject) => tcp.once('error', reject).listen(0, '127.0.0.1', resolve)),
      new Promise((resolve, reject) => unix.once('error', reject).listen(socket, resolve)),
    ]);
    const native = nativePostgresCommand(scratch);
    const probe = spawnSync(native.program, [...native.args, '-c', `
import os, pathlib, socket, sys
def denied(operation):
    try:
        operation()
    except PermissionError:
        return
    raise AssertionError("sandbox did not deny the operation")
outside = pathlib.Path(sys.argv[1])
assert not any(key in os.environ for key in ['DATABASE_URL', 'OPENAI_API_KEY', 'SSH_AUTH_SOCK'])
allowed = pathlib.Path("own-file")
allowed.write_text("temporary")
assert allowed.read_text() == "temporary"
denied(outside.read_text)
denied(lambda: outside.write_text("unexpected"))
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as client:
    denied(lambda: client.connect(("127.0.0.1", int(sys.argv[2]))))
with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as client:
    denied(lambda: client.connect(sys.argv[3]))
`, marker, String(tcp.address().port), socket], { cwd: scratch, env: native.env, encoding: 'utf8', timeout: 6000 });
    assert.equal(probe.status, 0, probe.error ?? probe.signal ?? probe.stderr);
  } finally {
    await Promise.all([tcp, unix].map(server => new Promise(resolve => server.close(resolve))));
    rmSync(outside, { recursive: true, force: true });
    rmSync(scratch, { recursive: true, force: true });
  }
});
