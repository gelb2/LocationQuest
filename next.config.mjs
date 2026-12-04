const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Referrer-Policy', value: 'same-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
];

export default {
  poweredByHeader: false,
  async headers() {
    return [
      { source: '/admin/:path*', headers: operatorHeaders },
      { source: '/api/admin/:path*', headers: [...operatorHeaders, {
        key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
      }] },
    ];
  },
};
