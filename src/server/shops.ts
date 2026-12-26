import { dataset } from "@almash/kit/place-data";
import { kitRef } from "@/lib/seo/data-blocks";
import { localPlaces } from "@/lib/seo/shops";

/** The core places the kit holds a census dataset for (none until the ingest has run). Shop place pages are indexed only there. */
export const shopPlaces = () => { const rows = dataset("census")?.rows ?? {}; return localPlaces(() => true).filter((p) => kitRef(p).slug in rows); };
