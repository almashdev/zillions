import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone Node build, one container on the Almash server behind Caddy (docs/hosting/README.md). Every response says
// which schema the build was made for. Private trees answer noindex. No cross-origin API access (the old site sent
// Access-Control-Allow-Origin: * with credentials on every API route).
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
const PRIVATE = ['/account', '/staff', '/admin', '/api', '/internal', '/sso', '/cart', '/checkout', '/order', '/q', '/files', '/sign', '/unsubscribe'];

const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ['@almash/kit'],
  // the portal's guides are the Markdown files of docs/guides, read at run time (src/server/guides.ts)
  outputFileTracingIncludes: { '/staff/guides': ['./docs/guides/*.md'], '/staff/guides/[slug]': ['./docs/guides/*.md'] },
  serverExternalPackages: ['postgres'],
  images: { unoptimized: true },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] },
      ...PRIVATE.flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  }
};
export default config;
