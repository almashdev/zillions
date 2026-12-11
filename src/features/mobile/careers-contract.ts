// The Careers apply form of the native app, as a pure module (no server import). It carries the checks of the central
// application form on almash.ca (site/src/features/careers/actions.ts): the same fields, words and limits. The app mirrors
// it in apps/zillions-native/src/careers.ts and a test keeps the two equal. The hub checks the rest (open role, country
// list of the role, one application per email, three a day).
import { cleanLead } from '@almash/kit/track';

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

const FIELDS = ['role', 'name', 'email', 'phone', 'country', 'experience', 'about'] as const;

/** A JSON body to trimmed strings (anything else is empty). */
export function readApply(raw: unknown): ApplyInput {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out = {} as ApplyInput;
  for (const k of FIELDS) out[k] = typeof o[k] === 'string' ? (o[k] as string).trim() : '';
  return out;
}

export interface ApplyClean { role: string; name: string; email: string | null; phone: string | null; country: string; experience: string; about: string }

/** The rules above plus the email and phone shape (kit cleanLead, the same reader as every lead form). */
export function checkApply(v: ApplyInput, roleCountries: readonly string[]): { ok: true; clean: ApplyClean } | { ok: false; problems: string[] } {
  const problems = ruleProblems(v, roleCountries);
  const cleaned = cleanLead({ name: v.name, email: v.email, phone: v.phone, form: 'careers' });
  if (!cleaned.ok) problems.push(cleaned.message);
  if (problems.length || !cleaned.ok) return { ok: false, problems };
  return { ok: true, clean: { role: v.role, name: cleaned.lead.name ?? v.name, email: cleaned.lead.email, phone: cleaned.lead.phone, country: countryByCode(v.country)!.code, experience: v.experience, about: v.about } };
}
