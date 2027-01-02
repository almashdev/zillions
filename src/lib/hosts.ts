// Which host a request is for, without the database (the proxy runs before any read): the root domain and local
// addresses are Zillions; every other host is a print shop store.
export function isRootHost(host: string, rootDomain: string): boolean {
  const h = host.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  const root = rootDomain.toLowerCase().replace(/:\d+$/, '');
  return h === root || h === 'localhost' || h === '127.0.0.1' || h === '';
}

/** Pages of the Zillions brand itself. A print shop store answers 404 for them: its visitors never see Zillions. */
export const ZILLIONS_ONLY = /^\/(about|faq|blog|services|for-print-shops|print-shops|careers|cost|custom|shipping|bundles|shop|pay|invoice|po|document|meet|calendar|partner|partners|partner-feed|partner-widget|r|investor|staff|admin|sso|app|guides|tools|how-it-works|reviews|compare|answers|rush-orders|decoration|placement|brands|in|for|shops|notes|og|llms\.txt|indexnow\.txt|sitemap\.xml|sitemap-shops\.xml|sitemaps|shops-sitemaps)(\/|$)/;
