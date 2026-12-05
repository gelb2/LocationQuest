import { readdirSync } from 'node:fs';

const schemaVersion = Math.max(...readdirSync('db/migrations').map(name => Number.parseInt(name, 10)).filter(Number.isFinite));

const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

// A file whose name carries its content hash never changes, so a phone keeps it for a year without asking again.
// Map layers are `<layer>-<12 hex of SHA-256>.json`, packed copies add `.gz`; Vite names its scripts `<name>-<8 characters>.js`.
// Fixed names (index.html, manifest.json) keep the default and are asked again on every open. [Map delivery](INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
const immutable = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];

// Korean time, the same for every process of one build.
process.env.LQ_BUILD ??= new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 16);

export default {
  poweredByHeader: false,
  env: { LQ_SCHEMA_VERSION: String(schemaVersion), LQ_BUILD: process.env.LQ_BUILD },
  // `/` for a visitor without a session is the page made ahead. The proxy decides and marks the request; before the file routes,
  // or app/page.tsx would answer. [방문자 첫 화면](INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
  async rewrites() {
    return { beforeFiles: [{ source: '/', has: [{ type: 'header', key: 'x-lq-visitor-home', value: '(?<edition>[\\w-]{1,64})' }], destination: '/visitor/:edition' }] };
  },
  async headers() {
    return [
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=()' },
      ] },
      { source: '/game-map/:dir(data|rings|tiles)/:area/:file([a-z]+-[0-9a-f]{12}\\.json(?:\\.gz)?)', headers: immutable },
      { source: '/game-map/assets/:file([^/]+-[A-Za-z0-9_-]{8}\\.(?:js|css))', headers: immutable },
      { source: '/admin/:path*', headers: operatorHeaders },
      // An operator standing at the sign fills in the photo point from the phone. Links here load the page anew to get this policy.
      { source: '/admin/places/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' }] },
      { source: '/api/admin/:path*', headers: [...operatorHeaders, {
        key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      }] },
    ];
  },
};
