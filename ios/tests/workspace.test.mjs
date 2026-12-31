import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { service } from '../../scripts/app-name.mjs';
import { edition } from '../scripts/editions.mjs';
import { generateWorkspace } from '../scripts/workspace.mjs';
import { root } from '../scripts/local.mjs';

const ios = join(root, 'ios'), host = join(ios, 'packages/LQSharedHost');
const fixtureTeam = 'TEAM123456';

test('one Swift package owns the native implementations and every app links it', () => {
  const manifest = readFileSync(join(host, 'Package.swift'), 'utf8');
  assert.match(manifest, /^\/\/ swift-tools-version: 5\.9/);
  assert.match(manifest, /\.iOS\(\.v17\)/);
  assert.match(manifest, /\.library\(name: "LQSharedHost", type: \.static/);
  assert.match(manifest, /publicHeadersPath: "include"/);
  assert.match(manifest, /cxxSettings:.*"-fobjc-arc"/);
  const files = readdirSync(ios, { recursive: true });
  for (const name of ['Trackpad.mm', 'Keyboard.mm', 'Retry.mm']) {
    assert.deepEqual(files.filter(file => file.endsWith('/' + name)), [`packages/LQSharedHost/Sources/LQSharedHost/${name}`]);
  }
  assert.ok(existsSync(join(host, 'Sources/LQSharedHost/include/LQSharedHost.h')));
  for (const spec of ['project.yml', 'application.yml']) {
    const text = readFileSync(join(ios, 'native', spec), 'utf8');
    assert.match(text, /packages:\s+LQSharedHost:\s+path:.*\/packages\/LQSharedHost/u);
    assert.match(text, /dependencies:\s+- package: LQSharedHost/u);
    assert.match(text, /OTHER_LDFLAGS: \$\(inherited\) -ObjC -lapp/u);
  }
});

test('XcodeGen writes two projects, the package reference and four shared schemes', {
  skip: spawnSync('xcodegen', ['--version']).status !== 0 && 'XcodeGen is unavailable',
}, t => {
  const output = realpathSync(mkdtempSync(join(tmpdir(), 'lq-workspace-test-')));
  t.after(() => rmSync(output, { recursive: true, force: true }));
  const signingEdition = edition('atlas', 'dev');
  const workspace = generateWorkspace({ output, version: '1.2.3', team: fixtureTeam, signingEdition });
  assert.equal(workspace, join(output, service + '.xcworkspace'));
  const xml = readFileSync(join(workspace, 'contents.xcworkspacedata'), 'utf8');
  const refs = [...xml.matchAll(/location="group:([^"]+)"/g)].map(([, path]) => resolve(output, path));
  assert.deepEqual(refs, [host, ...['SeoulAtlas', 'SeoulBreach'].map(name => join(output, name, name + '.xcodeproj'))]);
  for (const product of ['atlas', 'breach']) {
    const { target } = edition(product, 'prod');
    const project = join(output, target);
    const generated = readFileSync(join(project, target + '.xcodeproj/project.pbxproj'), 'utf8');
    assert.match(generated, /XCLocalSwiftPackageReference/);
    assert.match(generated, /LQSharedHost in Frameworks/);
    assert.match(generated, /main\.mm in Sources/);
    assert.match(generated, /Assets\.xcassets in Resources/);
    assert.match(generated, /PrivacyInfo\.xcprivacy in Resources/);
    assert.match(generated, new RegExp(`ASSETCATALOG_COMPILER_APPICON_NAME = ${product === 'atlas' ? 'AppIconAtlas' : 'AppIcon'};`));
    const plist = readFileSync(join(project, 'Info.plist'), 'utf8');
    assert.match(plist, /<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/u);
    assert.doesNotMatch(generated, /(?:Trackpad|Keyboard|Retry)\.mm/);
    assert.match(generated, /LQ_VARIANT_DIR = .*\/variants\/\w+\/\$\(LQ_CHANNEL\)/u);
    assert.match(generated, /\$\(LQ_VARIANT_DIR\)\/rust\/\$\(PLATFORM_NAME\)/u);
    assert.match(generated, /\$\(LQ_VARIANT_DIR\)\/assets\/web/u);
    assert.equal(generated.match(/baseConfigurationReference = .*\/\* development\.xcconfig \*\//g).length, 2);
    assert.equal(generated.match(/baseConfigurationReference = .*\/\* release\.xcconfig \*\//g).length, 1);
    for (const channel of ['prod', 'dev']) {
      const { configuration, id, mode, name, scheme } = edition(product, channel);
      const file = channel === 'prod' ? 'release.xcconfig' : 'development.xcconfig';
      const xcconfig = readFileSync(join(project, file), 'utf8');
      for (const line of [`PRODUCT_BUNDLE_IDENTIFIER = ${id}`, `LQ_DISPLAY_NAME = ${name}`, `LQ_MODE = ${mode}`, `LQ_CHANNEL = ${channel}`]) {
        assert.ok(xcconfig.split('\n').includes(line), line);
      }
      assert.equal(xcconfig.includes(`DEVELOPMENT_TEAM = ${fixtureTeam}`), id === signingEdition.id);
      const schemeXml = readFileSync(join(project, target + '.xcodeproj/xcshareddata/xcschemes', scheme + '.xcscheme'), 'utf8');
      const actions = ['LaunchAction', 'ArchiveAction', 'ProfileAction', 'AnalyzeAction', 'TestAction'];
      for (const action of actions) assert.match(schemeXml, new RegExp(`<${action}[^>]*buildConfiguration\\s*=\\s*"${configuration}"`));
    }
  }
});
