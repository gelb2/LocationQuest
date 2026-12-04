import { readdirSync } from 'node:fs';

const schemaVersion = Math.max(...readdirSync('db/migrations').map(name => Number.parseInt(name, 10)).filter(Number.isFinite));

const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

export default {
  poweredByHeader: false,
  env: { LQ_SCHEMA_VERSION: String(schemaVersion) },
  async headers() {
    return [
      { source: '/:path*', headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=()' },
      ] },
      { source: '/admin/:path*', headers: operatorHeaders },
      // An operator standing at the sign fills in the photo point from the phone. Links here load the page anew to get this policy.
      { source: '/admin/places/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' }] },
      { source: '/api/admin/:path*', headers: [...operatorHeaders, {
        key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      }] },
    ];
  },
};
