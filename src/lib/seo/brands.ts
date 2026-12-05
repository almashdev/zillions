// Apparel brands the SEO pages describe (REQ-028). Brand names are used only to name the product a customer asks for;
// there are no logos and no claim of a partnership. Each note says only what the brand is known for.
export type Fabric = "cotton" | "blend" | "poly";
export type Tier = "value" | "mid" | "premium";
export interface Brand { slug: string; name: string; products: string[]; fabrics: Fabric[]; tier: Tier; note: string }

const P: Record<string, string> = { t: "t-shirts", h: "hoodies", c: "crewnecks", l: "long-sleeve-shirts", p: "polos", j: "jackets", s: "snapback-hats", d: "dad-hats", b: "tote-bags" };
const F: Record<string, Fabric> = { c: "cotton", b: "blend", p: "poly" };
const T: Record<string, Tier> = { v: "value", m: "mid", p: "premium" };
const slugify = (n: string) => n.toLowerCase().replace(/&/g, "and").replace(/\+/g, "-plus-").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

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
Flexfit|sd|b|m|makes stretch-fit caps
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
New Era|sd|bc|m|makes fitted and snapback caps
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
`;

export const BRANDS: Brand[] = RAW.trim().split("\n").map((line) => {
  const [name, prods, fabs, tier, note] = line.split("|") as [string, string, string, string, string];
  return { slug: slugify(name), name, products: [...new Set([...prods].map((c) => P[c]!))], fabrics: [...new Set([...fabs].map((c) => F[c]!))], tier: T[tier]!, note };
}).sort((a, b) => a.name.localeCompare(b.name));
export const brandBySlug = (s: string) => BRANDS.find((b) => b.slug === s);
