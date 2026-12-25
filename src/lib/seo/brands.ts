// Apparel brands the SEO pages describe (REQ-028). Brand names are used only to name the product a customer asks for;
// there are no logos and no claim of a partnership. Each note says only what the brand is known for.
export type Fabric = "cotton" | "blend" | "poly";
export type Tier = "value" | "mid" | "premium";
export interface Brand { slug: string; name: string; products: string[]; fabrics: Fabric[]; tier: Tier; note: string; generic: boolean }

const P: Record<string, string> = { t: "t-shirts", h: "hoodies", c: "crewnecks", l: "long-sleeve-shirts", p: "polos", j: "jackets", s: "snapback-hats", f: "fitted-hats", d: "dad-hats", b: "tote-bags" };
const F: Record<string, Fabric> = { c: "cotton", b: "blend", p: "poly" };
const T: Record<string, Tier> = { v: "value", m: "mid", p: "premium" };
const slugify = (n: string) => n.toLowerCase().replace(/&/g, "and").replace(/\+/g, "-plus-").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Brands listed by category: the category supplies products, fabrics, tier and a plain note. These brands carry no
// brand-specific claim beyond what kind of apparel they make.
const CAT: Record<string, [string, string, string, string]> = {
  sp: ["tclhpjs", "pb", "m", "is a sportswear and athletic apparel brand"], ca: ["tchlpj", "cb", "m", "is an everyday clothing brand"],
  ou: ["jhtls", "pb", "m", "is an outdoor and technical apparel brand"], wk: ["tpjhs", "cb", "m", "is a workwear brand"],
  st: ["tchs", "c", "m", "is a streetwear brand"], hd: ["sd", "b", "m", "is a headwear brand"], gf: ["phjs", "pb", "m", "is a golf apparel brand"],
  sk: ["tchs", "cb", "m", "is a surf and skate apparel brand"], bg: ["b", "cp", "m", "is a bag and pack brand"],
  md: ["pj", "b", "m", "is a healthcare and scrubs uniform brand"], co: ["pjht", "bp", "m", "is a corporate and business apparel brand"],
  bl: ["tchl", "cb", "v", "is a wholesale blank apparel brand"], kd: ["tc", "c", "m", "is a children's apparel brand"],
  hk: ["thcjs", "cp", "m", "is a hockey and team sports apparel brand"]
};
// name | product letters | fabric letters | tier | note
const RAW = `
A4|tclpjh|pb|v|makes team and performance apparel: moisture-wicking tees, quarter-zips and jackets
Adidas|thpjsd|pb|p|makes performance tees, polos, fleece and caps
Allmade|thcl|b|p|makes sustainability-focused basics from blends that include recycled fibres
Alternative Apparel|thc|b|m|makes soft, vintage-feel tees and fleece with a relaxed fit
American Apparel|thcl|c|m|is known for fine-jersey cotton tees with a close fit
Anvil|tl|c|m|is known for lightweight ringspun cotton tees
ATC|thclsd|cb|v|is short for The Authentic T-Shirt Company, a Canadian blank brand of everyday cotton tees, fleece and caps sold through apparel distributors
Atlantis Headwear|sd|b|v|makes caps and blank headwear in many colours
Augusta Sportswear|tpj|p|v|makes team uniforms, athletic tees and warm-ups
Badger|tlp|p|v|makes moisture-wicking team and fitness apparel
BAGEDGE|b|c|v|makes canvas tote bags and promotional bags
Bayside|thcpl|cb|m|makes heavyweight cotton tees and fleece
BELLA+CANVAS|thcl|cb|m|is known for soft, fitted retail-style tees and fleece in a wide colour range
Brooks Brothers|pj|cb|p|sells polished corporate polos and outerwear
Bulwark|tpj|b|v|makes flame-resistant workwear for industrial crews
Carhartt|thjs|cb|m|makes heavy-duty workwear: pocket tees, hoodies, jackets and caps
Champion|thcl|cb|m|is known for fleece hoodies, crewnecks and athletic tees
Columbia|jph|p|p|makes outdoor jackets, fleece and polos
Comfort Colors|thcl|c|m|makes garment-dyed cotton tees and sweatshirts with a worn-in look
CornerStone|tpj|cb|v|makes work shirts, safety tees and rugged outerwear
Cotopaxi|jb|p|p|makes outdoor jackets, packs and bags
Decky|sd|b|v|makes structured and unstructured blank caps
Delta Apparel|thc|cb|v|makes cotton and cotton-blend tees and fleece for teams and events
Dickies|tpj|b|m|makes durable workwear: work shirts, polos and jackets
District|thclp|cb|m|makes fashion-forward tees, fleece and soft blends
Eddie Bauer|jph|pb|p|makes outdoor-inspired jackets, fleece and polos
Flexfit|sfd|b|m|makes stretch-fit caps
Fruit of the Loom|thclp|cb|v|makes affordable cotton and cotton-blend tees and fleece
Gildan|thclp|cb|v|is a Montreal company and one of the largest makers of blank tees and fleece
Hanes|thclp|cb|v|makes affordable cotton and blend tees, fleece and polos
Imperial|sd|b|m|makes structured and relaxed blank caps
Independent Trading|thc|cb|m|is known for heavyweight hoodies and sweatshirts
Jerzees|thclp|cb|v|makes affordable cotton-poly tees and fleece for schools, teams and events
Lane Seven|hc|cb|m|makes premium heavyweight fleece
LAT Apparel|thcl|cb|m|makes fitted tees and fleece for fashion and retail brands
Liberty Bags|b|c|v|makes canvas and cotton tote bags
Mega Cap|sd|b|v|makes blank caps in many styles
Mercer+Mettle|pjhlc|pb|p|makes polished corporate polos, jackets and knits
New Era|sfd|bc|m|makes fitted and snapback caps
Next Level Apparel|thcl|cb|m|makes fitted, soft tees and fleece in cotton and blends
Nike|thpjsd|pbc|p|makes performance polos, tees, jackets and caps
OGIO|bjp|p|p|makes bags and performance apparel
Otto Cap|sd|b|v|makes snapback, trucker and dad-style caps
Outdoor Research|jh|p|p|makes technical outerwear and fleece
Pacific Headwear|sd|b|m|makes fitted and adjustable caps
Patagonia|thjs|cbp|p|makes outdoor apparel, much of it with recycled or organic materials, and sells through its own corporate programme
Port & Company|thclb|cb|v|makes value-priced tees, fleece and totes for events and teams
Port Authority|pjhsd|bpc|m|makes corporate polos, jackets and caps
Rabbit Skins|t|c|v|makes cotton infant and toddler tees and bodysuits
Red Kap|tpj|b|v|makes industrial work shirts and uniforms
Richardson|sd|bc|m|makes structured caps, including a well-known trucker cap
Roots|thc|cb|m|is a Toronto apparel company known for fleece and cotton basics
Russell Athletic|thc|cb|v|makes team fleece and athletic tees
Russell Outdoors|tjh|b|m|makes outdoor and hunting apparel
SOL'S|tph|cb|v|makes cotton tees, polos and fleece for promotional use
Spacecraft|sd|b|m|makes beanies and headwear
Sport-Tek|tlpjh|p|v|makes moisture-wicking polyester tees, polos and jackets
Sportsman|sd|b|v|makes blank caps and headwear
Stanley/Stella|thc|c|p|makes organic cotton tees and sweats with a sustainability focus
tentree|thclj|cb|p|is a Vancouver company making eco-conscious apparel from organic cotton and recycled blends
The North Face|jhp|p|p|makes outdoor jackets, fleece and polos
Tommy Bahama|p|b|p|makes resort-style polos and shirts
TravisMathew|phjs|bp|p|makes golf and travel polos, hoodies and caps
Under Armour|thpjs|p|p|makes performance tees, polos, fleece and caps
Valucap|sd|b|v|makes value-priced blank caps
Volunteer Knitwear|chth|c|m|makes heavyweight fleece, hoodies and varsity-style sweats
Wink|pj|b|m|makes healthcare scrubs and uniforms
Yupoong|sd|b|v|makes the Classics line of snapback, trucker and dad caps
Callaway|@gf|m|makes golf apparel, caps and bags
Coal Harbour|@co|m|makes corporate outerwear, polos and tees
DryFrame|@wk|m|makes insulated and weather-resistant workwear
KOI|@md|m|makes healthcare scrubs and uniforms
Original Penguin|@ca|p|makes retro-styled polos, tees and outerwear
Realtree|@ou|m|is a camouflage pattern brand used on hunting apparel and caps
INIVI|@ca
Puma|@sp
Reebok|@sp
New Balance|@sp
ASICS|@sp
Fila|@sp
Kappa|@sp
Hummel|@sp
Umbro|@sp
Mizuno|@sp
Lotto|@sp
Diadora|@sp
Speedo|@sp
Spalding|@sp
Everlast|@sp
Gymshark|@sp
Lululemon|@sp|p
Athleta|@sp
Alo Yoga|@sp|p
Fabletics|@sp
Vuori|@sp|p
Holloway|@sp|m|makes team uniforms, jackets and spirit wear
Soffe|@sp
Macron|@sp
Joma|@sp
Erreà|@sp
Givova|@sp
Warrior|@hk
Bauer|@hk|m|is a Canadian hockey brand that also sells team apparel
CCM|@hk|m|is a Canadian hockey brand that also sells team apparel
Easton|@sp
Rawlings|@sp
Wilson|@sp
Spyder|@ou
Boxercraft|@bl
J. America|@bl
MV Sport|@sp
Code Five|@sp
Burnside|@ca
Colortone|@bl
Authentic Pigment|@bl
Econscious|@bl|m|makes organic cotton and recycled-fibre basics
Tri-Mountain|@co
Harriton|@co
Devon and Jones|@co
Core 365|@co
Team 365|@sp
Elevate|@co
Spiro|@sp
Stormtech|@co|m|is a Canadian maker of technical outerwear and corporate apparel
Sierra Pacific|@wk
Chef Works|@wk|m|makes chef coats, aprons and kitchen uniforms
Edwards Garment|@co
Vantage|@co
Blue Generation|@bl
Charles River|@co
Landway|@co
Weatherproof|@co
Alstyle|@bl
Los Angeles Apparel|@st|m|makes heavyweight made-in-USA cotton basics
Continental Clothing|@bl
B and C Collection|@bl
Build Your Brand|@bl
Just Hoods|@bl
Kustom Kit|@bl
Result|@bl
Threadfast Apparel|@bl
Shaka Wear|@st
Cotton Heritage|@bl
Pro Club|@bl|v|makes heavyweight cotton tees popular in streetwear
Tultex|@bl
Levi's|@ca
Gap|@ca
Old Navy|@ca
Banana Republic|@ca
American Eagle|@ca
Abercrombie and Fitch|@ca
Hollister|@ca
Aeropostale|@ca
Uniqlo|@ca
H and M|@ca
Zara|@ca
Mango|@ca
Forever 21|@ca
Urban Outfitters|@ca
J.Crew|@ca
Lands' End|@ca
Tommy Hilfiger|@ca
Calvin Klein|@ca
Ralph Lauren|@ca
Lacoste|@ca
Guess|@ca
Wrangler|@wk
Lee|@wk
Dockers|@ca
Joe Fresh|@ca|v|is a Canadian everyday clothing brand
Aritzia|@ca
Reitmans|@ca
Bonds|@ca
Jockey|@ca
Nautica|@ca
Gant|@ca
Superdry|@ca
Diesel|@ca
G-Star Raw|@ca
Replay|@ca
Jack and Jones|@ca
Esprit|@ca
Benetton|@ca
Desigual|@ca
Hackett|@ca
Barbour|@ou
Stone Island|@ca
C.P. Company|@ca
Ben Sherman|@ca
Fred Perry|@ca|m|is a British brand known for the twin-tipped polo shirt
Lyle and Scott|@ca
Pepe Jeans|@ca
Cotton On|@ca
Zumiez|@sk
Hurley|@sk
Quiksilver|@sk
Billabong|@sk
Volcom|@sk
O'Neill|@sk
RVCA|@sk
Roxy|@sk
Element|@sk
Vans|@sk
Thrasher|@sk
Santa Cruz|@sk
Huf|@sk
Obey|@st
Stussy|@st
Supreme|@st
A Bathing Ape|@st
ASSC|@st|m|is short for Anti Social Social Club, a streetwear brand
Palace|@st
Kith|@st
Essentials|@st|m|is the Fear of God Essentials streetwear line
Reigning Champ|@ca|p|is a Vancouver brand known for heavyweight fleece
Timberland|@wk
Ariat|@wk
DeWalt|@wk
Caterpillar|@wk
Helly Hansen|@ou
Big Bill|@wk
Tough Duck|@wk|m|is a Canadian workwear brand
Kodiak|@wk|m|is a Canadian work boot and workwear brand
Walls|@wk
Key Industries|@wk
Berne|@wk
5.11 Tactical|@wk
Blauer|@wk
Propper|@wk
Condor|@wk
Canada Goose|@ou|p
Arc'teryx|@ou|p
MEC|@ou|m|is short for Mountain Equipment Company, a Canadian outdoor retailer and apparel brand
Marmot|@ou
Haglofs|@ou
Mammut|@ou
Jack Wolfskin|@ou
Berghaus|@ou
Fjallraven|@ou|p
L.L.Bean|@ou
Kuhl|@ou
prAna|@ou
Mountain Hardwear|@ou
Salomon|@ou
Rab|@ou
Montane|@ou
Norrona|@ou
Decathlon Quechua|@ou
Mossy Oak|@ou|m|is a camouflage pattern brand used on hunting apparel and caps
Browning|@ou
TaylorMade|@gf
Titleist|@gf
Ping|@gf
Cutter and Buck|@gf|m|makes golf and corporate polos and outerwear
Peter Millar|@gf|p
FootJoy|@gf
Greg Norman|@gf
Antigua|@gf
Sunice|@gf|m|is a Canadian golf and outdoor apparel brand
Johnnie-O|@gf|p
Vineyard Vines|@ca|p
Van Heusen|@co
Arrow|@co
Perry Ellis|@co
Haggar|@co
Geoffrey Beene|@co
47 Brand|@hd|m|makes team and lifestyle caps
Mitchell and Ness|@hd
Zephyr|@hd
Stetson|@hd
Kangol|@hd
Brixton|@hd
Goorin Bros|@hd
Outdoor Cap|@hd
Pukka Caps|@hd
Legacy|@hd
Melin|@hd|p
Ahead|@hd|m|makes golf and sport caps
Top of the World|@hd
Cap America|@hd
Dri Duck|@hd
Tilley|@hd|m|is a Canadian maker of travel hats and clothing
Herschel Supply|@bg|m|is a Vancouver bag and backpack brand
JanSport|@bg
Eastpak|@bg
Osprey|@bg
Dakine|@bg
Gemline|@bg|m|makes promotional bags and business accessories
Q-Tees|@bl
Timbuk2|@bg
Carter's|@kd
OshKosh B'gosh|@kd
The Children's Place|@kd
Cherokee|@md
Dickies Medical|@md
Grey's Anatomy|@md
Landau|@md
FIGS|@md
Jaanuu|@md
Healing Hands|@md
Barco One|@md
Med Couture|@md
`;

export const BRANDS: Brand[] = (() => {
  const seen = new Set<string>();
  return RAW.trim().split("\n").flatMap((line): Brand[] => {
    const [name, a, b2, c, d] = line.split("|") as [string, string, string, string, string];
    const slug = slugify(name);
    if (seen.has(slug)) return [];
    seen.add(slug);
    if (a!.startsWith("@")) {
      const [prods, fabs, tier, note] = CAT[a!.slice(1)]!;
      return [{ slug, name, products: [...new Set([...prods].map((x) => P[x]!))], fabrics: [...new Set([...fabs].map((x) => F[x]!))], tier: T[b2 || tier]!, note: c || note, generic: true }];
    }
    return [{ slug, name, products: [...new Set([...a!].map((x) => P[x]!))], fabrics: [...new Set([...b2!].map((x) => F[x]!))], tier: T[c!]!, note: d!, generic: false }];
  }).sort((x, y) => x.name.localeCompare(y.name));
})();
export const brandBySlug = (s: string) => BRANDS.find((b) => b.slug === s);
