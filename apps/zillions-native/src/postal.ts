// A Canadian postal code fills in its province and, where the whole delivery area lies in one city, the city. The table
// is in the code: nothing a person types is sent to anybody. An area that covers several towns fills in the province
// only. The app has the same file (apps/zillions-native/src/postal.ts; a test compares the two). The province by first
// letter is the database's rule (app.postal_province).
const CODE = /^([ABCEGHJ-NPRSTVXY])(\d)([ABCEGHJ-NPRSTV-Z])(\d)([ABCEGHJ-NPRSTV-Z])(\d)$/;
const PROVINCE: Record<string, string> = { A: 'NL', B: 'NS', C: 'PE', E: 'NB', G: 'QC', H: 'QC', J: 'QC', K: 'ON', L: 'ON', M: 'ON', N: 'ON', P: 'ON', R: 'MB', S: 'SK', T: 'AB', V: 'BC', X: 'NT', Y: 'YT' };
const ALL = 'ABCEGHJKLMNPRSTVWXYZ';
// city: the delivery areas that are wholly in it, as "first two characters, then the third letters"
const CITIES: Record<string, string> = {
  'St. John\'s': 'A1ABCEGH', Halifax: 'B3HJKLMNPRS', Charlottetown: 'C1AE', 'Saint John': 'E2HJKLMNP', Moncton: 'E1CEG', Fredericton: 'E3ABC',
  'Québec': 'G1BCEGHJKLMNPRSTVWXY', 'Montréal': `H1${ALL} H2${ALL} H3ABCEGHJKLMNSTVW H4ABCEGHJKLMNRST H8NPRSTYZ`, Laval: `H7${ALL}`, Longueuil: 'J4GHJKLMN', Gatineau: 'J8PRTVXYZ J9AHJ', Sherbrooke: 'J1EGHJKLNR',
  Ottawa: `K1${ALL} K2ABCEGHJKLMPRSTVW`, Kingston: 'K7KLMP', Toronto: [1, 2, 3, 4, 5, 6, 8, 9].map((n) => `M${n}${ALL}`).join(' '),
  Mississauga: 'L4TVWXYZ L5ABCEGHJKLMNPRSTVW', Brampton: 'L6PRSTVWXYZ L7A', Markham: 'L3PRS L6BCEG', Vaughan: 'L4HKL', 'Richmond Hill': 'L4BCES', Oakville: 'L6HJKLM', Burlington: 'L7LMNPRST', Hamilton: 'L8EGHJKLMNPRSTVW L9ABC', Barrie: 'L4MN',
  Kitchener: 'N2ABCEGHMNPR', Waterloo: 'N2JKLTV', Guelph: 'N1CEGHKL', London: 'N5VWXYZ N6ABCEGHJKLMNP', Windsor: 'N8PRSTWXY N9ABCEG',
  Winnipeg: 'R2CGHJKLMNPRVWXY R3ABCEGHJKLMNPRSTVWXY', Regina: 'S4NPRSTVWXYZ', Saskatoon: 'S7HJKLMNPRSTVW',
  Calgary: 'T1Y T2ABCEGHJKLMNPRSTVWXYZ T3ABCEGHJKLMNPRS', Edmonton: `T5${ALL} T6ABCEGHJKLMNPRSTVWX`, 'Red Deer': 'T4NPR', Lethbridge: 'T1HJK',
  Vancouver: 'V5KLMNPRSTVWXYZ V6ABCEGHJKLMNPRSTZ', Burnaby: 'V5ABCEGHJ', Richmond: 'V6VWXY V7ABCE', Surrey: 'V3RSTVWXZ V4ANP', Kelowna: 'V1PVWXY', Victoria: 'V8NPRSTVWXYZ',
  Whitehorse: 'Y1A', Yellowknife: 'X1A'
};
const AREA = new Map<string, string>();
for (const [city, areas] of Object.entries(CITIES)) for (const a of areas.split(' ')) for (const last of a.slice(2)) AREA.set(a.slice(0, 2) + last, city);

export interface Near { postal_code: string; province: string; city: string | null }
/** What a whole postal code says about the address, or null while it is not one (yet). */
export function nearPostal(typed: string): Near | null {
  const m = CODE.exec(typed.toUpperCase().replace(/[\s-]/g, ''));
  if (!m) return null;
  const area = m[1]! + m[2] + m[3];
  // the north shares one letter: X0A, X0B and X0C are Nunavut
  return { postal_code: `${area} ${m[4]}${m[5]}${m[6]}`, province: /^X0[ABC]$/.test(area) ? 'NU' : PROVINCE[m[1]!]!, city: AREA.get(area) ?? null };
}

/** The address after the postal code was typed. A town the person wrote stays; an empty city, or one this table knows
 *  (so also the one filled in from the code before), follows the postal code. */
export function withPostal<T extends { postal_code: string; province: string; city: string }>(was: T, typed: string): T {
  const now = nearPostal(typed), city = was.city.trim();
  if (!now) return { ...was, postal_code: typed };
  return { ...was, postal_code: now.postal_code, province: now.province, city: now.city && (city === '' || Object.hasOwn(CITIES, city)) ? now.city : was.city };
}
