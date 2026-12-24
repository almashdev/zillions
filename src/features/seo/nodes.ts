import type { Node } from "@almash/kit/seo";
import { ORIGIN } from "@/lib/site-seo";

// The kit's Service node points its provider at #business, which only a site with a LocalBusiness node has, and types every
// served area as a city. Zillions publishes an Organization (#organization) and serves the whole country.
export const siteService = (n: Node): Node => ({ ...n, provider: { "@id": `${ORIGIN}#organization` }, areaServed: { "@type": "Country", name: "Canada" } });
