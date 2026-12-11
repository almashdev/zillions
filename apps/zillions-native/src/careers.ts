// The Careers apply form of the app: the rules of the central form on almash.ca. The block between the markers is the
// same text as src/features/mobile/careers-contract.ts in the site (careers.test.ts keeps them equal). The server checks
// again with the kit's email and phone reader and the hub checks the role.
// careers-form:begin
export interface Country { code: string; name: string }
// ISO 3166-1 alpha-2 countries the central form offers (site/src/features/careers/countries.ts)
export const COUNTRIES: readonly Country[] = [
  { code: 'CA', name: 'Canada' }, { code: 'US', name: 'United States' }, { code: 'MX', name: 'Mexico' }, { code: 'CO', name: 'Colombia' },
  { code: 'BR', name: 'Brazil' }, { code: 'AR', name: 'Argentina' }, { code: 'PE', name: 'Peru' }, { code: 'JM', name: 'Jamaica' },
  { code: 'GB', name: 'United Kingdom' }, { code: 'IE', name: 'Ireland' }, { code: 'PT', name: 'Portugal' }, { code: 'ES', name: 'Spain' },
  { code: 'PL', name: 'Poland' }, { code: 'RO', name: 'Romania' }, { code: 'RS', name: 'Serbia' }, { code: 'UA', name: 'Ukraine' }, { code: 'TR', name: 'Turkey' },
  { code: 'EG', name: 'Egypt' }, { code: 'MA', name: 'Morocco' }, { code: 'NG', name: 'Nigeria' }, { code: 'GH', name: 'Ghana' }, { code: 'KE', name: 'Kenya' },
  { code: 'ZA', name: 'South Africa' }, { code: 'IQ', name: 'Iraq' }, { code: 'JO', name: 'Jordan' }, { code: 'LB', name: 'Lebanon' }, { code: 'AE', name: 'United Arab Emirates' },
  { code: 'PK', name: 'Pakistan' }, { code: 'IN', name: 'India' }, { code: 'BD', name: 'Bangladesh' }, { code: 'LK', name: 'Sri Lanka' }, { code: 'NP', name: 'Nepal' },
  { code: 'PH', name: 'Philippines' }, { code: 'ID', name: 'Indonesia' }, { code: 'VN', name: 'Vietnam' }, { code: 'MY', name: 'Malaysia' }, { code: 'TH', name: 'Thailand' }
];
export const countryByCode = (code: string): Country | null => COUNTRIES.find((c) => c.code === code.toUpperCase()) ?? null;

export const MIN_EXPERIENCE = 20;
export const MAX_ANSWER = 2000;
export const APPLY_PER_HOUR = 5;

export interface ApplyInput { role: string; name: string; email: string; phone: string; country: string; experience: string; about: string }

/** The form's own rules, word for word as on almash.ca. `roleCountries` is the role's applicant country list (empty: any). */
export function ruleProblems(v: ApplyInput, roleCountries: readonly string[]): string[] {
  const problems: string[] = [];
  if (!v.name) problems.push('Name: add your full name.');
  if (!v.email) problems.push('Email: add an email address so we can reply.');
  const country = countryByCode(v.country);
  if (!country) problems.push('Country: choose where you live.');
  else if (roleCountries.length && !roleCountries.includes(country.code)) problems.push(`Country: this role is not open to applicants in ${country.name} right now.`);
  if (v.experience.length < MIN_EXPERIENCE) problems.push('Experience: tell us about your experience in a few sentences.');
  if (v.experience.length > MAX_ANSWER || v.about.length > MAX_ANSWER) problems.push('Keep each answer under 2,000 characters.');
  return problems;
}
// careers-form:end

export interface ApplyForm { name: string; email: string; phone: string; country: string; experience: string; about: string }
export const EMPTY_FORM: ApplyForm = { name: '', email: '', phone: '', country: '', experience: '', about: '' };
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** What is wrong with the form, in the site's words; empty when it can be sent. Role countries: the role's applicant list (empty: any). */
export function formProblems(f: ApplyForm, roleCountries: readonly string[]): string[] {
  const t = { name: f.name.trim(), email: f.email.trim(), phone: f.phone.trim(), country: f.country.trim(), experience: f.experience.trim(), about: f.about.trim() };
  const out = ruleProblems({ role: '', ...t }, roleCountries);
  if (t.email && !EMAIL.test(t.email)) out.push('That email address does not look right. Check it and try again.');
  return out;
}

/** The countries the role takes (all of them when the role lists none). */
export const countriesFor = (roleCountries: readonly string[]): Country[] => (roleCountries.length ? COUNTRIES.filter((c) => roleCountries.includes(c.code)) : [...COUNTRIES]);
