// A day in words, the same day the website and the emails say: a moment is read in Toronto, a plain date (2027-01-04) stays itself.
// Read in world time, an order of 7 in the evening stood in the app under the next day.
export const longDay = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const plain = /^\d{4}-\d{2}-\d{2}$/.test(iso);
  return new Date(plain ? `${iso}T12:00:00Z` : iso).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric', timeZone: plain ? 'UTC' : 'America/Toronto' });
};
