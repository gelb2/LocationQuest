import { readdirSync, readFileSync } from 'node:fs';

const schemaVersion = Math.max(...readdirSync('db/migrations').map(name => Number.parseInt(name, 10)).filter(Number.isFinite));

const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const apiPolicy = { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" };

// The music player (game-mode/src/ui/music-player.js) plays YouTube in a frame and loads no script of YouTube's into the page.
// `media-src blob:` below is for the music files the user picks from the device.
const musicFrame = 'frame-src https://www.youtube.com';
// The YouTube account of the music player, open only where a client ID is set: the Data API and the revoke address, and playlist pictures.
const youtubeAccount = Boolean(JSON.parse(readFileSync('game-mode/src/ui/youtube-account.json', 'utf8')).clientId);
const accountConnect = youtubeAccount ? ' https://www.googleapis.com https://oauth2.googleapis.com' : '';
const accountImage = youtubeAccount ? ' https://i.ytimg.com' : '';

// The game map is a page made ahead, so its policy is fixed: its scripts and workers are its own files and it draws with WebGL.
// Its styles are its own files too: the sound button's moved from a <style> element to style.css. The phone check opens the map in a frame of the same origin.
const mapPolicy = {
  key: 'Content-Security-Policy',
  value: ["default-src 'none'", "script-src 'self'", "worker-src 'self'", "connect-src 'self'" + accountConnect, "img-src 'self' data:" + accountImage,
    "style-src 'self'", "font-src 'self'", "manifest-src 'self'", "media-src blob:", musicFrame, "frame-ancestors 'self'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; '),
};

// The game mode is a page of its own built from game-mode/ (script and styles are files of its own, so scripts need no 'unsafe-inline').
// Inline style attributes stay (the draft's panel is written with them). Sound files and their list come from the same origin.
const gameModePolicy = {
  key: 'Content-Security-Policy',
  value: ["default-src 'none'", "script-src 'self'", "style-src 'self'", "style-src-attr 'unsafe-inline'", "img-src 'self' data: blob:" + accountImage, "media-src 'self' blob:", "connect-src 'self'" + accountConnect,
    musicFrame, "frame-ancestors 'none'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; '),
};

const everyPage = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), geolocation=(self), microphone=(), payment=()' },
];
const mapHeaders = [{ key: 'Permissions-Policy', value: 'camera=(), geolocation=(self), microphone=(), payment=()' }, mapPolicy];

// Another city's map files come from the map store (Cloudflare R2) when map-store.json is enabled, or from LQ_MAP_ORIGIN for a local check.
// The proxy fetches them (src/proxy.ts) with the headers below: `next start` drops this file's headers on a rewrite to another origin.
// [Cloudflare R2 지도 저장소](INFRASTRUCTURE-MIGRATION-CANON.md#cloudflare-r2-지도-저장소)
const mapStore = JSON.parse(readFileSync('map-store.json', 'utf8'));
// Only Vercel's build takes the store: that upload leaves the store's cities out (release.sh), while a local build and its checks serve
// the files of this folder and make no outside connection.
const mapOrigin = (process.env.LQ_MAP_ORIGIN || (mapStore.enabled && process.env.VERCEL ? mapStore.origin : '')).replace(/\/$/, '');
// The edition of the map lists in the store, which release.sh passes to Vercel's build (vercel deploy --build-env LQ_MAP_EDITION=…).
const mapEdition = mapOrigin && /^[0-9a-f]{12}$/.test(process.env.LQ_MAP_EDITION ?? '') ? process.env.LQ_MAP_EDITION : '';

// Korean time, the same for every process of one build.
process.env.LQ_BUILD ??= new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16);

export default {
  poweredByHeader: false,
  // 앱은 원본 이미지 파일을 쓴다. Next.js 이미지 변환 경로에서 파생 이미지를 보내지 않는다.
  images: { unoptimized: true },
  // LQ_HOST=cloudflare comes from cloudflare/build.mjs. [클라우드플레어 워커](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
  env: { LQ_HOST: process.env.LQ_HOST ?? '', LQ_SCHEMA_VERSION: String(schemaVersion), LQ_BUILD: process.env.LQ_BUILD, LQ_MAP_STORE: mapOrigin, LQ_MAP_EDITION: mapEdition, LQ_MAP_CITIES: mapStore.cities.join(' '),
    LQ_MAP_HEADERS: JSON.stringify(Object.fromEntries([...everyPage, ...mapHeaders].map(({ key, value }) => [key, value]))) },
  // `/` for a visitor without a session is the page made ahead. The proxy decides and marks the request; before the file routes,
  // or app/page.tsx would answer. [방문자 첫 화면](INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
  // `/game-map` and `/game-mode` are pages of their own, as Vercel's file serving answers them in production; `next start` has no folder index.
  async rewrites() {
    return {
      beforeFiles: [{ source: '/', has: [{ type: 'header', key: 'x-lq-visitor-home', value: '(?<edition>[\\w-]{1,64})' }], destination: '/visitor/:edition' }],
      afterFiles: [{ source: '/game-map', destination: '/game-map/index.html' }, { source: '/game-mode', destination: '/game-mode/index.html' }],
    };
  },
  async headers() {
    return [
      // A later entry with the same key replaces an earlier one. Pages that load in the app keep the policy of the page that loaded first:
      // location is used along the whole way (home, course, mission), the camera only by a mission and the phone check, and every link
      // to those two loads the page anew. [참가자 화면의 카메라·위치](OPERATOR-SECURITY-CANON.md#참가자-화면의-카메라위치)
      { source: '/:path*', headers: everyPage },
      ...['/quests/:path*', '/check'].map(source => ({ source, headers: [{ key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=()' }] })),
      // JSON, photos and redirects: nothing in them runs or frames.
      ...['/api/:path*', '/mcp/:path*', '/.well-known/:path*'].map(source => ({ source, headers: [apiPolicy] })),
      // The map is its own page and never takes photos.
      { source: '/game-map/:path*', headers: mapHeaders },
      { source: '/game-mode/:path*', headers: [gameModePolicy] },
      { source: '/admin/:path*', headers: operatorHeaders },
      // An operator standing at the sign fills in the photo point from the phone, and photographs a place feature there for its field check.
      // Links here from other operator pages load the page anew to get this policy.
      { source: '/admin/places/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=(self), payment=()' }] },
      { source: '/api/admin/:path*', headers: operatorHeaders },
      // The sign-in answer carries the authorization code in its address; the page it shows sends no referrer at all.
      { source: '/api/session/callback', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }] },
    ];
  },
};
