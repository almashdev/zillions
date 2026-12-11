import 'server-only';
import { MOBILE_API_VERSION, type MobileAnswer } from '@/features/mobile/contract';

// The answer shape of every /api/m/v1 route (one copy for the customer handlers and the staff handlers).
export const H = { 'cache-control': 'no-store', 'x-zillions-mobile-api': String(MOBILE_API_VERSION) };
export const json = <T,>(a: MobileAnswer<T>, status = 200) => Response.json(a, { status, headers: H });
export const ok = <T,>(data: T) => json({ ok: true, data });
export const fail = (code: Extract<MobileAnswer<never>, { ok: false }>['code'], error: string, status: number) => json({ ok: false, code, error }, status);
