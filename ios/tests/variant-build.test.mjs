import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { standaloneEntry } from '../../src/shared/server/map-entry.mjs';
import { buildOptions } from '../scripts/build.mjs';
import { app, root, trial } from '../scripts/local.mjs';
import { rustEnvironment, rustPaths } from '../scripts/rust.mjs';
import { workspace } from '../scripts/workspace.mjs';
import { kinds, workspaceCommand } from '../scripts/xcode.mjs';
import { appProcesses, deviceEdition } from '../scripts/device.mjs';

const value = (args, option) => args[args.indexOf(option) + 1];

test('each device and simulator build selects exactly one product, channel and SDK', () => {
  const outputs = new Set();
  for (const product of ['atlas', 'breach']) for (const channel of ['prod', 'dev']) for (const kind of ['simulator', 'device']) {
    const { edition, ready } = buildOptions([`--product=${product}`, `--channel=${channel}`, `--for=${kind}`, '--built']);
    const args = workspaceCommand(kind, edition), paths = rustPaths(edition, kinds[kind].simulator);
    const target = product === 'atlas' ? 'SeoulAtlas' : 'SeoulBreach', dev = channel === 'dev';
    const sdk = kind === 'simulator' ? 'iphonesimulator' : 'iphoneos';
    assert.equal(ready, true);
    assert.equal(value(args, '-workspace'), workspace);
    assert.equal(value(args, '-scheme'), dev ? target + 'Dev' : target);
    assert.equal(value(args, '-configuration'), dev ? 'Development' : 'Release');
    assert.equal(value(args, '-destination'), kinds[kind].destination);
    assert.equal(value(args, '-derivedDataPath'), join(edition.work, 'derived-' + kind));
    assert.equal(paths.destination, join(edition.work, 'rust', sdk));
    assert.equal(paths.cargoTarget, join(edition.work, 'cargo'));
    assert.equal(paths.triple, kind === 'simulator' ? 'aarch64-apple-ios-sim' : 'aarch64-apple-ios');
    outputs.add(paths.destination);
  }
  assert.equal(outputs.size, 8);
});

test('Rust receives complete iOS window settings and explicit entry and variant markers', () => {
  const ios = JSON.parse(readFileSync(join(root, 'tauri/src-tauri/tauri.ios.conf.json'), 'utf8'));
  for (const product of ['atlas', 'breach']) for (const channel of ['prod', 'dev']) {
    const { edition } = buildOptions([`--product=${product}`, `--channel=${channel}`, '--for=simulator']);
    const env = rustEnvironment(edition, '1.2.3', { LQ_ENTRY_MODE: 'wrong', LQ_VARIANT_MARKER: 'wrong' });
    const config = JSON.parse(env.TAURI_CONFIG);
    assert.equal(env.LQ_ENTRY_MODE, edition.mode);
    assert.equal(env.LQ_VARIANT_MARKER, `LQ_VARIANT:${product}:${channel}:${edition.mode}`);
    assert.deepEqual(config, {
      ...ios, identifier: edition.id, version: '1.2.3', productName: edition.name,
      app: { ...ios.app, windows: [{ ...ios.app.windows[0], title: edition.name, url: standaloneEntry(edition.mode).slice(1) }] },
    });
  }
  for (const legacy of [app, trial]) {
    const env = rustEnvironment(legacy, '1.2.3', { LQ_ENTRY_MODE: 'battle', LQ_VARIANT_MARKER: 'LQ_VARIANT:breach:dev:battle' });
    assert.equal(env.LQ_ENTRY_MODE, undefined);
    assert.equal(env.LQ_VARIANT_MARKER, undefined);
    assert.deepEqual(JSON.parse(env.TAURI_CONFIG), { identifier: legacy.id, version: '1.2.3' });
  }
  assert.equal(buildOptions([]).edition, trial);
  assert.equal(buildOptions([]).kind, 'device');
  assert.equal(buildOptions(['--app', '--built', '--for=archive']).edition, app);
});

test('device commands target the selected install ID and reserve measurement for validation', () => {
  const selectors = { product: 'breach', channel: 'dev' };
  const selected = deviceEdition('install', selectors), prod = deviceEdition('install', { ...selectors, channel: 'prod' });
  for (const task of ['install', 'open', 'stop', 'remove']) assert.deepEqual(deviceEdition(task, selectors), selected);
  for (const task of ['run', 'code', 'pull', 'trace']) {
    assert.throws(() => deviceEdition(task, selectors), /install, open, stop, remove/);
    assert.equal(deviceEdition(task, {}), trial);
  }
  const apps = [
    { bundleIdentifier: prod.id, url: 'file:///private/var/containers/Bundle/Application/prod/SeoulBreach.app/' },
    { bundleIdentifier: selected.id, url: 'file:///private/var/containers/Bundle/Application/dev/SeoulBreach.app/' },
  ];
  const processes = [
    { processIdentifier: 10, executable: '/var/containers/Bundle/Application/prod/SeoulBreach.app/SeoulBreach' },
    { processIdentifier: 20, executable: 'file:///var/containers/Bundle/Application/dev/SeoulBreach.app/SeoulBreach' },
  ];
  assert.deepEqual(appProcesses(selected, apps, processes), [20]);
  assert.deepEqual(appProcesses(prod, apps, processes), [10]);
  assert.deepEqual(appProcesses(selected, apps.slice(0, 1), processes), []);
});
