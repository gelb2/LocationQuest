import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
    if (mode) env.LQ_ENTRY_MODE = mode;
    const args = ['test', '--offline', '--quiet', ...validation ? ['--features', 'validation'] : []];
    const run = spawnSync(cargo, args, { cwd: folder, env, encoding: 'utf8' });
    assert.ifError(run.error);
    assert.equal(run.status, 0, `${mode ?? 'legacy'}/${validation}\n${run.stdout}\n${run.stderr}`);
    assert.match(run.stdout, new RegExp(`test result: ok\\. ${validation ? 9 : 14} passed`, 'u'));
  }
});
