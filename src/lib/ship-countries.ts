// The countries the checkout ships to: the `shipping.countries` setting, applied by siteData() with the price tables. Every
// page that says "we ship there" asks here, so the copy can never promise a country the checkout refuses.
let countries = new Set(["CA"]);
export function applyShipCountries(list: readonly string[] | null | undefined): void { if (list?.length) countries = new Set(list); }
export const shipsToCountry = (cc: string): boolean => countries.has(cc);
