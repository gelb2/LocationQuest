import { appBundles } from './tools/app-bundles.mjs';
// 정본: [구역](../design/RENDERING-STRATEGY-CANON.md#구역)
import { lighterThree } from './tools/three-frame-cost.mjs';
import { constants, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { packTileCoordinates } from './tools/pack-tile-coordinates.mjs';
import { packSeoulDistance } from './tools/pack-seoul-distance.mjs';
import { bakeLandmarks } from './tools/bake-landmarks.mjs';
import { packFlight } from './tools/pack-flight.mjs';
import { packRest } from './tools/pack-rest.mjs';
import { packFarPicture, packFinishes, packHanCover, packPhotos } from './tools/pack-pictures.mjs';
import { gzipSync } from 'node:zlib';
import { recordCommit } from './tools/build-commit.mjs';

/** Each scene layer also goes out gzip-compressed beside itself, so any server sends the small file. The loader checks the unpacked bytes. */
// 두 빌드가 겹치면 뒤의 것이 앞 빌드의 폴더를 비운다(--emptyOutDir). 같은 폴더로 나가는 빌드는 앞의 것이 끝날 때까지 기다린다.
const oneAtATime = () => {
  let lock;
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const release = () => { if (lock && existsSync(lock) && readFileSync(lock, 'utf8') === String(process.pid)) unlinkSync(lock); };
  return {
    name: 'one-build-at-a-time',
    apply: 'build',
    async configResolved(config) {
      lock = resolve(config.root, config.build.outDir) + '.lock';
      mkdirSync(dirname(lock), { recursive: true });
      for (;;) {
        try { writeFileSync(lock, String(process.pid), { flag: 'wx' }); break; } catch (error) { if (error.code !== 'EEXIST') throw error; }
        const holder = Number(existsSync(lock) && readFileSync(lock, 'utf8'));
        if (holder && !alive(holder)) unlinkSync(lock); else await new Promise(done => setTimeout(done, 1000));
      }
      process.once('exit', release);
    },
  };
};

const bootMarkup = () => readFileSync(new URL('./src/boot.inc', import.meta.url), 'utf8');
const bootInTemplate = (markup = bootMarkup()) => `<template id="boot-template">${markup}</template>`;

function homeMarkup(page, markup) {
  return page
    .replace('<meta name="theme-color"', '<link rel="preload" as="image" href="/game-map/entry/seoul-phone.webp" media="(pointer: coarse) and (max-width: 500px), (pointer: coarse) and (max-height: 500px)">\n<link rel="preload" as="image" href="/game-map/entry/seoul-mobile.webp" media="(max-width: 720px) and (orientation: portrait) and (pointer: fine)">\n<link rel="preload" as="image" href="/game-map/entry/seoul.webp" media="(pointer: fine) and (width > 720px), (pointer: fine) and (orientation: landscape), (pointer: coarse) and (width > 500px) and (height > 500px)">\n<meta name="theme-color"')
    .replace('<html lang="ko">', '<html lang="ko" data-landscape="cw">')
    .replace('<body data-page="home">', '<body data-page="home" data-boot>')
    .replace('<!-- boot -->', markup);
}

function loadingMarkup(html) {
  if (!html.includes('<!-- loading -->')) return html;
  const cover = readFileSync(new URL('./src/shared/loading.inc', import.meta.url), 'utf8');
  return html.replace('<!-- loading -->', cover + '<template id="loading-template">' + cover + '</template>');
}

const packedLayers = () => {
  let out, files;
  return {
    name: 'packed-layers',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
      files = config.publicDir;
    },
    async closeBundle() {
      const index = join(out, 'index.html');
      if (!existsSync(index)) return;
      recordCommit(out);
      const codeOnly = cheat && process.env.LQ_CODE_ONLY === '1';
      // 원본과 빌드 파일을 함께 두는 동안 복제 가능한 볼륨에서는 같은 디스크 블록을 쓴다.
      if (files && !codeOnly) cpSync(files, out, { recursive: true, mode: constants.COPYFILE_FICLONE });
      // 이미 만든 치트 빌드에 코드만 다시 넣는다(npm run build:cheat -- code). 지도 자료는 앞의 빌드 것을 쓴다.
      if (codeOnly) return;
      const seoul = join(out, 'cities/seoul');
      if (existsSync(join(seoul, 'far/ground.json'))) await packSeoulDistance(seoul);
      await packHanCover(seoul);
      for (const root of [out, seoul]) await packFarPicture(root);
      await packPhotos(join(out, 'assets/surfaces'));
      await packFinishes(join(out, 'assets/facades'));
      // The photographed surfaces in a GPU's own format compress as well; the map asks for the packed copy first.
      for (const file of readdirSync(join(out, 'assets/surfaces')).filter(name => name.endsWith('.ktx'))) writeFileSync(join(out, 'assets/surfaces', file + '.gz'), gzipSync(readFileSync(join(out, 'assets/surfaces', file)), { level: 9 }));
      // Every city's files lie under its own path (geodata/cities.json): Gwangju's at the top, Seoul's under cities/seoul/.
      const cities = Object.values(JSON.parse(readFileSync(new URL('./geodata/cities.json', import.meta.url))).cities).map(city => join(out, city.path));
      for (const root of cities) for (const folder of ['data', 'rings', 'tiles'].map(name => join(root, name)).filter(existsSync)) for (const region of readdirSync(folder)) for (const file of statSync(join(folder, region)).isDirectory() ? readdirSync(join(folder, region)) : []) {
        const path = join(folder, region, file);
        if (!/^[a-z]+-[0-9a-f]{12}\.json$/.test(file)) continue;
        const plain = readFileSync(path), packed = gzipSync(plain, { level: 9 });
        writeFileSync(path + '.gz', packed);
        // A city past the first goes out packed only, so the deployment stays within its size: the map asks for the packed copy first.
        // The map takes a packed copy only up to the plain size, so a small layer that packs larger stays plain.
        if (root !== cities[0] && packed.length < plain.length) unlinkSync(path);
      }
      if (existsSync(join(seoul, 'tiles/index.json'))) {
        packTileCoordinates(seoul);
        await bakeLandmarks(seoul);
        await packFlight(seoul);
        packRest(seoul);
      }
    },
  };
};

// The chunk that holds the GPU resource helpers keeps their name whatever else Rollup puts in it; the bundle check looks for it.
const chunkFileNames = chunk => chunk.moduleIds.some(id => id.endsWith('/src/webgl-resources.js')) ? 'assets/webgl-resources-[hash].js' : 'assets/[name]-[hash].js';

/** 전투(battle=)는 게임 모드의 원본 이식 코드(game-mode/src)를 그대로 가져다 쓴다. 그 코드가 부르는 THREE 는 src/render, 장면은 src/battle 로 잇는다. */
const battleModules = () => {
  const game = resolve(import.meta.dirname, '../game-mode/src') + '/', own = resolve(import.meta.dirname, 'src/battle') + '/';
  const render = resolve(import.meta.dirname, 'src/render') + '/';
  return { name: 'battle-modules', enforce: 'pre', resolveId(source, importer) {
    if (!importer?.startsWith(game)) return null;
    if (/\/compat\/three\.js$/.test(source)) return render + 'three.js';
    if (/\/scene\.js$/.test(source)) return own + 'scene.js';
    return null;
  } };
};

// 정본: [치트 검증판](../design/BATTLE-CANON.md#치트-검증판)
/** 치트 빌드는 이 값 하나로 켠다(npm run build:cheat). 켜지 않으면 `__LQ_CHEAT__` 뒤의 코드가 산출물에서 빠진다. */
const cheat = process.env.LQ_CHEAT === '1';
const cheatWall = () => ({
  name: 'cheat-wall',
  configResolved(config) {
    const deployed = resolve(import.meta.dirname, '../public') + '/';
    if (config.command === 'build' && (resolve(config.root, config.build.outDir) + '/').startsWith(deployed)) throw new Error('치트 빌드는 배포 폴더(public)로 내보내지 않습니다. npm run build:cheat 를 쓰세요.');
  },
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'cheat-wall.js', source: readFileSync(new URL('./src/cheat/wall.js', import.meta.url), 'utf8') });
  },
  // 저장소를 나누는 스크립트가 게임보다 먼저 돌아야 한다.
  transformIndexHtml: html => html.replace('<title>', '<title>치트 · ').replace('<head>', '<head>\n<script src="/game-map/cheat-wall.js"></script>'),
});

const bootTemplate = {
  name: 'boot-template',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (/^\/game-map\/home\.html(?:\?|$)/u.test(request.url)) request.url = request.url.replace('/game-map/home.html', '/game-map/index.html?home=1&').replace('&?', '&');
      else if (/^\/home\.html(?:\?|$)/u.test(request.url)) request.url = request.url.replace('/home.html', '/index.html?home=1&').replace('&?', '&');
      next();
    });
  },
  transformIndexHtml: { order: 'pre', handler(html, context) {
    if (context.originalUrl?.includes('home=1')) return homeMarkup(html, bootMarkup());
    if (!context.bundle) html = html.replace('<!-- boot -->', bootInTemplate());
    return loadingMarkup(html);
  } },
};

function bootDocument() {
  let plugins;
  return {
    name: 'boot-document',
    enforce: 'post',
    configResolved(config) { plugins = config.plugins; },
    generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      const page = String(index.source);
      // 첫 화면의 글을 달리 쓰는 앱 빌드는 `api.bootMarkup`으로 문구를 바꾼다.
      const markup = plugins.reduce((text, { api }) => api?.bootMarkup?.(text) ?? text, bootMarkup());
      this.emitFile({ type: 'asset', fileName: 'home.html', source: homeMarkup(page, markup) });
      index.source = page.replace('<!-- boot -->', bootInTemplate(markup));
    },
  };
}

// Both editions use the same build flag. A client without this definition cannot start visit collection.
const define = { __LQ_CHEAT__: String(cheat), 'import.meta.env.LQ_VISITS': String(!cheat) };
const bundles = appBundles();
const input = Object.fromEntries(['index', 'explore', 'battle'].map(name => [name, resolve(import.meta.dirname, name + '.html')]));
export default {
  define,
  plugins: [bootTemplate, lighterThree(), battleModules(), bootDocument(), bundles.plugin, oneAtATime(), packedLayers(), cheat && cheatWall()],
  worker: { plugins: () => [bundles.worker()] },
  build: { copyPublicDir: false, rollupOptions: { input, output: { chunkFileNames } } },
};
