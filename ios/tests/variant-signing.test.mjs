import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOptions, signingTeam } from '../scripts/build.mjs';
import { xcconfig } from '../scripts/workspace.mjs';
import { archived, workspaceCommand } from '../scripts/xcode.mjs';

const selection = ['--product=atlas', '--channel=dev'];
const { edition } = buildOptions([...selection, '--for=unsigned']);

test('unsigned builds never look up a team or enable provisioning', () => {
  const unavailable = () => { throw new Error('local.json should stay unread'); };
  for (const kind of ['simulator', 'unsigned', 'archive']) {
    const args = workspaceCommand(kind, edition);
    for (const setting of ['CODE_SIGNING_ALLOWED=NO', 'CODE_SIGNING_REQUIRED=NO', 'CODE_SIGN_IDENTITY=']) assert.ok(args.includes(setting));
    assert.ok(args.every(arg => !arg.startsWith('-allowProvisioning')));
    assert.equal(signingTeam(kind, unavailable), undefined);
    assert.doesNotMatch(xcconfig(edition, signingTeam(kind, unavailable)), /DEVELOPMENT_TEAM/);
    assert.throws(() => workspaceCommand(kind, edition, { register: true }), /--register/);
    assert.throws(() => buildOptions([...selection, `--for=${kind}`, '--register']), /--register/);
  }
  assert.deepEqual(workspaceCommand('archive', edition).slice(-3), ['-archivePath', archived(edition), 'archive']);
});

test('signed device and iPad-on-Mac commands allow explicit registration', () => {
  const settings = () => ({ team: 'TEAM123456' });
  for (const kind of ['device', 'mac']) {
    assert.ok(workspaceCommand(kind, edition).includes('-allowProvisioningUpdates'));
    assert.ok(!workspaceCommand(kind, edition).includes('-allowProvisioningDeviceRegistration'));
    assert.ok(workspaceCommand(kind, edition, { register: true }).includes('-allowProvisioningDeviceRegistration'));
    assert.match(xcconfig(edition, signingTeam(kind, settings)), /DEVELOPMENT_TEAM = TEAM123456/);
  }
  assert.ok(workspaceCommand('mac', edition).includes('platform=macOS,arch=arm64,variant=Designed for iPad'));
});

test('standalone builds require both selectors and an explicit destination', () => {
  assert.throws(() => buildOptions(selection), /--for/);
  assert.throws(() => buildOptions(['--product=atlas', '--for=unsigned']), /channel/i);
  assert.throws(() => buildOptions(['--channel=prod', '--for=unsigned']), /product/i);
  assert.throws(() => buildOptions([...selection, '--app', '--for=unsigned']), /--app/);
});
