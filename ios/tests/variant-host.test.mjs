import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const bin = join(process.env.CARGO_HOME ?? join(homedir(), '.cargo'), 'bin');
const cargo = existsSync(join(bin, 'cargo')) ? join(bin, 'cargo') : 'cargo';
const at = file => JSON.stringify(fileURLToPath(new URL('../../' + file, import.meta.url)));

test('Rust launch, recovery and web policy agree for Legacy, Atlas, Breach and validation', t => {
  const folder = mkdtempSync(join(tmpdir(), 'lq-variant-host-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  // The app's lockfile keeps this crate on the versions `cargo fetch` downloads, so --offline works on a clean machine.
  copyFileSync(new URL('../../tauri/src-tauri/Cargo.lock', import.meta.url), join(folder, 'Cargo.lock'));
  writeFileSync(join(folder, 'Cargo.toml'), `
[package]
name = "lq-entry-policy-tests"
version = "0.0.0"
edition = "2021"
[features]
validation = []
[dependencies]
http = "1"
url = "2"
serde_json = "1"
[lib]
path = "test.rs"
`);
  // The actual request and URL types without linking the platform webview.
  writeFileSync(join(folder, 'test.rs'), `
#![allow(dead_code)]
extern crate self as tauri;
pub use http;
pub use url::Url;
#[path = ${at('tauri/src-tauri/src/entry.rs')}]
mod entry;
mod platform {
    #[path = ${at('ios/host/entry.rs')}]
    mod entry;
    #[cfg(not(feature = "validation"))]
    #[path = ${at('ios/host/revive.rs')}]
    mod revive;
}
#[path = ${at('tauri/src-tauri/src/web.rs')}]
mod web;
`);
  for (const [mode, validation] of [[undefined, false], ['explore', false], ['battle', false], ['battle', true]]) {
    const env = { ...process.env, PATH: bin + delimiter + process.env.PATH, CARGO_TARGET_DIR: join(folder, 'target') };
    delete env.LQ_ENTRY_MODE;
    delete env.LQ_VARIANT_MARKER;
    const marker = `LQ_VARIANT:${mode === 'explore' ? 'atlas' : 'breach'}:dev:${mode}`;
    if (mode) {
      env.LQ_ENTRY_MODE = mode;
      env.LQ_VARIANT_MARKER = marker;
    }
    const args = ['test', '--offline', '--quiet', '--message-format=json', ...validation ? ['--features', 'validation'] : []];
    const run = spawnSync(cargo, args, { cwd: folder, env, encoding: 'utf8' });
    assert.ifError(run.error);
    assert.equal(run.status, 0, `${mode ?? 'legacy'}/${validation}\n${run.stdout}\n${run.stderr}`);
    assert.match(run.stdout, new RegExp(`test result: ok\\. ${validation ? 9 : 14} passed`, 'u'));
    const artifact = run.stdout.split('\n').filter(line => line.startsWith('{')).map(line => JSON.parse(line))
      .find(item => item.reason === 'compiler-artifact' && item.profile.test && item.executable);
    assert.ok(artifact?.executable);
    const executable = readFileSync(artifact.executable);
    if (mode && !validation) assert.ok(executable.includes(`\0${marker}\0`));
    else assert.equal(executable.includes('\0LQ_VARIANT:'), false);
  }
});
