// The catalogue filters: the site's catalogue page and the native app read the same lists.
export const PRODUCT_TYPES: { value: string; label: string }[] = [
  { value: "", label: "All Products" },
  { value: "t-shirt", label: "T-Shirts" },
  { value: "hoodie", label: "Hoodies" },
  { value: "crewneck", label: "Crewnecks" },
  { value: "hat-snapback", label: "Snapback Hats" },
  { value: "hat-fitted", label: "Fitted Hats" },
  { value: "hat-dad", label: "Dad Hats" },
  { value: "tote-bag", label: "Tote Bags" },
  { value: "long-sleeve", label: "Long Sleeves" },
  { value: "polo", label: "Polos" },
  { value: "jacket", label: "Jackets" },
  { value: "promo", label: "Promo Products" },
];

export const METHODS: { value: string; label: string }[] = [
  { value: "", label: "Any method" },
  { value: "screen_print", label: "Screen printing" },
  { value: "embroidery", label: "Embroidery" },
  { value: "dtf", label: "DTF" },
  { value: "dtg", label: "DTG" },
];

export const CATALOG_PAGE_SIZE = 24;
