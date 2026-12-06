import { readdirSync } from 'node:fs';

const schemaVersion = Math.max(...readdirSync('db/migrations').map(name => Number.parseInt(name, 10)).filter(Number.isFinite));

const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

const apiPolicy = { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" };

// The game map is a page made ahead, so its policy is fixed: its scripts and workers are its own files and it draws with WebGL.
// Its styles are its own files too: the sound button's moved from a <style> element to style.css. The phone check opens the map in a frame of the same origin.
const mapPolicy = {
  key: 'Content-Security-Policy',
  value: ["default-src 'none'", "script-src 'self'", "worker-src 'self'", "connect-src 'self'", "img-src 'self' data:",
    "style-src 'self'", "font-src 'self'", "frame-ancestors 'self'", "base-uri 'none'", "form-action 'none'", "object-src 'none'"].join('; '),
};

// A file whose name carries its content hash never changes, so a phone keeps it for a year without asking again.
// Map layers are `<layer>-<12 hex of SHA-256>.json`, packed copies add `.gz`, the far ground `far/<part>-<12 hex>.bin|webp`; Vite names its scripts `<name>-<8 characters>.js`.
// Fixed names (index.html, manifest.json) keep the default and are asked again on every open. [Map delivery](INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];

// Korean time, the same for every process of one build.
process.env.LQ_BUILD ??= new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16);

export default {
  poweredByHeader: false,
  env: { LQ_SCHEMA_VERSION: String(schemaVersion), LQ_BUILD: process.env.LQ_BUILD },
  // `/` for a visitor without a session is the page made ahead. The proxy decides and marks the request; before the file routes,
  // or app/page.tsx would answer. [방문자 첫 화면](INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
  // `/game-map` is the map's own page, as Vercel's file serving answers it in production; `next start` has no folder index.
  async rewrites() {
    return {
      beforeFiles: [{ source: '/', has: [{ type: 'header', key: 'x-lq-visitor-home', value: '(?<edition>[\\w-]{1,64})' }], destination: '/visitor/:edition' }],
      afterFiles: [{ source: '/game-map', destination: '/game-map/index.html' }],
    };
  },
  async headers() {
    return [
      // A later entry with the same key replaces an earlier one. Pages that load in the app keep the policy of the page that loaded first:
      // location is used along the whole way (home, course, mission), the camera only by a mission and the phone check, and every link
      // to those two loads the page anew. [참가자 화면의 카메라·위치](OPERATOR-SECURITY-CANON.md#참가자-화면의-카메라위치)
      { source: '/:path*', headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), geolocation=(self), microphone=(), payment=()' },
      ] },
      ...['/quests/:path*', '/check'].map(source => ({ source, headers: [{ key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=()' }] })),
      // JSON, photos and redirects: nothing in them runs or frames.
      ...['/api/:path*', '/mcp', '/.well-known/:path*'].map(source => ({ source, headers: [apiPolicy] })),
      // The map is its own page and never takes photos.
      { source: '/game-map/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(), geolocation=(self), microphone=(), payment=()' }, mapPolicy] },
      { source: '/game-map/:dir(data|rings|tiles)/:area/:file([a-z]+-[0-9a-f]{12}\\.json(?:\\.gz)?)', headers: immutable },
      { source: '/game-map/assets/:file([^/]+-[A-Za-z0-9_-]{8}\\.(?:js|css))', headers: immutable },
      // The far ground seen from above: heights, picture and boxes carry 12 hex of their content; far/ground.json names them and is asked again.
      { source: '/game-map/far/:file([a-z]+-[0-9a-f]{12}\\.(?:bin|webp))', headers: immutable },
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
