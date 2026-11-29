import type { NextConfig } from 'next';

const isProd = process.env.NODE_ENV === 'production';

function buildCspHeader(): string {
  const apiOrigin = process.env.API_URL || 'http://localhost:4000';
  const filesOrigin =
    process.env.NEXT_PUBLIC_FILES_ORIGIN ||
    (isProd ? '' : 'http://localhost:9000 http://127.0.0.1:9000');
  const connectSources = ["'self'", 'ws:', 'wss:', apiOrigin, filesOrigin, 'https:']
    .filter(Boolean)
    .join(' ');

  const directives = [
    "default-src 'self'",
    // Next.js hydration and theme bootstrap require 'unsafe-inline' unless nonce middleware is active;
    // keep 'unsafe-eval' disabled in production.
    isProd
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    `img-src 'self' data: blob: ${filesOrigin} https:`.trim(),
    "worker-src 'self' blob:",
    `connect-src ${connectSources}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return directives.join('; ');
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@texly/shared', '@texly/latex'],
  async headers() {
    const securityHeaders = [
      { key: 'Content-Security-Policy', value: buildCspHeader() },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
      },
    ];

    if (isProd) {
      securityHeaders.push({
        key: 'Strict-Transport-Security',
        value: 'max-age=31536000; includeSubDomains',
      });
    }

    return [
      {
        source: '/(.*)',
        headers: securityHeaders,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.API_URL || 'http://localhost:4000'}/api/:path*`,
      },
      {
        source: '/socket.io/:path*',
        destination: `${process.env.API_URL || 'http://localhost:4000'}/socket.io/:path*`,
      },
    ];
  },
};

export default nextConfig;
