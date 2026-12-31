import { existsSync, mkdirSync, readFileSync, realpathSync, rmdirSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { service } from '../../scripts/app-name.mjs';
import { atEnd } from '../../tauri/scripts/aqua.mjs';
import { version as versionNow } from '../../tauri/scripts/stage.mjs';
import { edition } from './editions.mjs';
import { direct, own, root, run } from './local.mjs';

const ios = join(root, 'ios'), host = join(ios, 'packages/LQSharedHost');
const directory = join(own, 'workspace'), workspaceName = service + '.xcworkspace';
export const workspace = join(directory, workspaceName);

// Build commands share the generated projects and can rewrite their signing settings.
export async function withWorkspaceLock(work) {
  const lock = join(own, 'workspace.lock');
  mkdirSync(own, { recursive: true });
  mkdirSync(lock);
  const done = () => rmdirSync(lock);
  const detach = atEnd(done);
  try { return await work(); }
  finally { detach(); done(); }
}

export function xcconfig({ id, name, mode, channel }, team) {
  if (team !== undefined && !/^[A-Z0-9]{10}$/u.test(team)) throw new Error('Invalid iOS development team.');
  return [
    `PRODUCT_BUNDLE_IDENTIFIER = ${id}`,
    `LQ_DISPLAY_NAME = ${name}`,
    `LQ_MODE = ${mode}`,
    `LQ_CHANNEL = ${channel}`,
    ...team ? [`DEVELOPMENT_TEAM = ${team}`] : [],
    '',
  ].join('\n');
}

// Avoid invalidating Xcode's project cache each time the inputs are restaged.
function write(path, text) {
  if (!existsSync(path) || readFileSync(path, 'utf8') !== text) writeFileSync(path, text);
}

export function generateWorkspace({ version, team, signingEdition, output = directory } = {}) {
  mkdirSync(output, { recursive: true });
  output = realpathSync(output);
  const refs = [relative(output, host)];
  for (const product of ['atlas', 'breach']) {
    const release = edition(product, 'prod'), development = edition(product, 'dev');
    const { target } = release, project = join(output, target);
    const settings = selected => selected.id === signingEdition?.id ? team : undefined;
    mkdirSync(project, { recursive: true });
    write(join(project, 'release.xcconfig'), xcconfig(release, settings(release)));
    write(join(project, 'development.xcconfig'), xcconfig(development, settings(development)));
    run('xcodegen', ['generate', '--quiet', '--spec', join(ios, 'native/application.yml'), '--project', project, '--project-root', project], {
      env: { ...process.env, LQ_IOS: relative(project, ios), LQ_PRODUCT: product, LQ_TARGET: target, LQ_VERSION: version, LQ_APPICON: product === 'atlas' ? 'AppIconAtlas' : 'AppIcon' },
    });
    refs.push(`${target}/${target}.xcodeproj`);
  }
  const path = join(output, workspaceName);
  const escape = value => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  mkdirSync(path, { recursive: true });
  write(join(path, 'contents.xcworkspacedata'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<Workspace version="1.0">',
    ...refs.flatMap(ref => [`  <FileRef location="group:${escape(ref)}">`, '  </FileRef>']),
    '</Workspace>',
    '',
  ].join('\n'));
  return path;
}

if (direct(import.meta)) await withWorkspaceLock(() => console.log(generateWorkspace({ version: versionNow().version })));
