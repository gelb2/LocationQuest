// 맥·윈도 독립 앱(Atlas, Breach)의 선택지, 타우리 설정, 환경 변수. app.mjs 가 부른다. 파일을 쓰거나 빌드하지 않는다.
// 제품을 적지 않으면 통합 앱이다. Breach 정식판과 번들 ID 가 같아 서로를 덮어쓴다.
import { join } from 'node:path';
import { appVariant } from '../../../scripts/app-name.mjs';
import { variantMarker, variantMode } from '../../../tauri/scripts/variant.mjs';

const flags = ['cheat', 'measure', '--built', '--windows', '--sandbox'];

/** 인수를 읽는다. `--product` 와 `--channel` 은 함께 쓰고, 치트판·측정판·샌드박스와는 섞지 않는다. */
export function options(args) {
  const named = {}, unknown = [];
  for (const arg of args) {
    const [, key, value] = /^--(product|channel)=(.*)$/.exec(arg) ?? [];
    if (key) {
      if (key in named) throw new Error('--' + key + ' 는 한 번만 씁니다.');
      named[key] = value;
    } else if (!flags.includes(arg)) unknown.push(arg);
  }
  const variant = 'product' in named || 'channel' in named;
  if (args.includes('cheat') && args.includes('measure')) throw new Error('치트판과 측정판은 따로 만듭니다.');
  if (unknown.length) throw new Error('모르는 인수 ' + unknown.join(' '));
  if (variant) {
    if (!('product' in named) || !('channel' in named)) throw new Error('--product 와 --channel 은 함께 씁니다.');
    const mixed = ['cheat', 'measure', '--sandbox'].filter(arg => args.includes(arg));
    if (mixed.length) throw new Error('독립 앱에는 ' + mixed.join(', ') + ' 를 쓰지 않습니다.');
    appVariant(named.product, named.channel);
  }
  return { cheat: args.includes('cheat'), measure: args.includes('measure'), built: args.includes('--built'), windows: args.includes('--windows'), sandbox: args.includes('--sandbox'), product: named.product, channel: named.channel };
}

export function edition(root, product, channel) {
  const identity = appVariant(product, channel), mode = variantMode(product);
  const work = join(root, '.local-data/tauri/variants', product, channel);
  return { product, channel, ...identity, mode, work, web: join(work, 'web'), marker: variantMarker({ product, channel, mode }) };
}

// 타우리 설정의 경로는 tauri/src-tauri 에서 본다.
const resource = path => '../../' + path + '/';

/** 설정에 덧씌울 값(JSON Merge Patch). `windows` 는 tauri.conf.json 의 app.windows 다. 배열은 통째로 바뀌어 모두 넘겨야 한다. */
export function profile({ version, identity: { name, title, id }, info, sandbox = false, variant, windows, signingIdentity }) {
  const base = { version, productName: name, identifier: id, bundle: { macOS: { infoPlist: info, ...sandbox && { entitlements: 'Entitlements.plist' } } } };
  if (!variant) return base;
  return {
    ...base,
    mainBinaryName: name,
    app: { windows: windows.map(window => window.label === 'main' ? { ...window, title } : window) },
    bundle: {
      macOS: { ...base.bundle.macOS, ...signingIdentity && { signingIdentity } },
      resources: { [resource('.local-data/tauri/web')]: null, [resource(`.local-data/tauri/variants/${variant.product}/${variant.channel}/web`)]: 'web/' },
      ...variant.product === 'atlas' && { icon: ['icons/atlas/32x32.png', 'icons/atlas/icon.icns', 'icons/atlas/icon.ico'] },
    },
  };
}

/** 물려받은 진입 모드는 언제나 지운다. 독립 앱일 때만 새로 넣는다. */
export function environment(inherited, variant) {
  const env = { ...inherited };
  delete env.LQ_ENTRY_MODE;
  delete env.LQ_VARIANT_MARKER;
  if (variant) Object.assign(env, { LQ_ENTRY_MODE: variant.mode, LQ_VARIANT_MARKER: variant.marker });
  return env;
}
