// Every form that carries a file with its fields, and how large its file may be. One list for the page (it says so before anything is sent) and for
// the route /api/form/[name] (it refuses before it reads). They do not go through a server action: Next.js stops those at 1 MB.
export const FILE_FORMS = {
  expense: { bytes: 15 * 1024 * 1024, large: 'The receipt is larger than 15 MB. Take a smaller photo.' },
  receipt: { bytes: 15 * 1024 * 1024, large: 'The receipt is larger than 15 MB. Take a smaller photo.' },
  'company-document': { bytes: 20 * 1024 * 1024, large: 'The file is larger than 20 MB.' },
  'payout-file': { bytes: 10_000_000, large: 'The file is larger than 10 MB. Download one month at a time.' },
  customers: { bytes: 1_000_000, large: 'The file is larger than 1 MB. Split it and import the parts.' },
  catalogue: { bytes: 5_000_000, large: 'The file is larger than 5 MB. Split it and import the parts.' },
  'shop-store': { bytes: 2_000_000, large: 'The logo is larger than 2 MB. Save a smaller PNG or JPEG.' },
  'shop-document': { bytes: 20 * 1024 * 1024, large: 'The file is larger than 20 MB.' }
} as const;
export type FileFormName = keyof typeof FILE_FORMS;
