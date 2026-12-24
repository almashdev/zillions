// Where a tracking number can be followed. Only the two formats we can tell apart for certain are linked: UPS (1Z and 16
// characters) and Canada Post (16 digits, or two letters, nine digits and CA). Any other number is shown as text.
export function trackingLink(raw: string | null | undefined): { carrier: string; url: string } | null {
  const n = (raw ?? '').replace(/\s/g, '').toUpperCase();
  if (/^1Z[0-9A-Z]{16}$/.test(n)) return { carrier: 'UPS', url: `https://www.ups.com/track?tracknum=${n}` };
  if (/^\d{16}$/.test(n) || /^[A-Z]{2}\d{9}CA$/.test(n)) return { carrier: 'Canada Post', url: `https://www.canadapost-postescanada.ca/track-reperage/en#/details/${n}` };
  return null;
}
