const operatorHeaders = [
  { key: 'Cache-Control', value: 'private, no-store' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  { key: 'Referrer-Policy', value: 'no-referrer' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
];

export default {
  poweredByHeader: false,
  async headers() {
    return ['/admin/:path*', '/api/admin/:path*'].map(source => ({ source, headers: operatorHeaders }));
  },
};
