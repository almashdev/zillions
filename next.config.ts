import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone Node build, one container on the Almash server behind Caddy (docs/hosting/README.md). Every response says
// which schema the build was made for. Private trees answer noindex. No cross-origin API access (the old site sent
// Access-Control-Allow-Origin: * with credentials on every API route).
const noindex = [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }];
const PRIVATE = ['/app', '/account', '/staff', '/admin', '/api', '/internal', '/sso', '/cart', '/checkout', '/order', '/invoice', '/q', '/files', '/sign', '/document', '/unsubscribe', '/shop', '/po', '/partner', '/partner-feed', '/partner-widget', '/r'];

// The place tables and the kit's facts about places (people, income, weather) are read from disk at run time, so the build must
// carry them. Without the kit's files the cards were missing on the live site only (almash REQ-112).
const PLACE_DATA = ['./data/places/*', './node_modules/@almash/kit/data/place-data/*'];
const PLACE_ROUTES = [...['brands', 'decoration', 'placement', 'compare', 'for', 'in', 'shops'].map((r) => `/${r}/[...slug]`), '/in', '/sitemap.xml', '/sitemap-shops.xml', '/sitemaps/[file]', '/shops-sitemaps/[file]'];

const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // the title, description and canonical are in the first HTML chunk for every client (not streamed into the body
  // after it), so a slow first render cannot leave a page without its description for Lighthouse or a crawler
  htmlLimitedBots: /.*/,
  transpilePackages: ['@almash/kit'],
  // the portal's guides are the Markdown files of docs/guides, read at run time (src/server/guides.ts)
  outputFileTracingIncludes: { ...Object.fromEntries(PLACE_ROUTES.map((r) => [r, PLACE_DATA])), '/staff/guides': ['./docs/guides/*.md'], '/staff/guides/[slug]': ['./docs/guides/*.md'] },
  // a file a person sends (artwork, a proof, a PDF to sign) passes the proxy whole: without this it is cut at 10 MB
  experimental: { proxyClientMaxBodySize: '52mb' },
  serverExternalPackages: ['postgres'],
  images: { unoptimized: true },
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' },
      // the store app's universal links and app links (R2b)
      { source: '/.well-known/apple-app-site-association', destination: '/api/app-links/apple' },
      { source: '/apple-app-site-association', destination: '/api/app-links/apple' },
      { source: '/.well-known/assetlinks.json', destination: '/api/app-links/android' }
    ];
  },
  // /admin has no page of its own: everyone starts on Today
  async redirects() {
    return [{ source: '/admin', destination: '/staff', permanent: false }, { source: '/sitemap-places.xml', destination: '/sitemap.xml', permanent: true }, ...['Icon01', 'Icon_201', 'Logo01', 'Logo_201'].map((n) => ({ source: `/${n}.jpg`, destination: `/${n}.webp`, permanent: true }))];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }, { key: 'x-almash-contract', value: 'v1' }] },
      ...PRIVATE.flatMap((p) => [{ source: p, headers: noindex }, { source: `${p}/:path*`, headers: noindex }]),
      ...(process.env.APP_ENV === 'staging' ? [{ source: '/:path*', headers: noindex }] : [])
    ];
  }
};
export default config;
