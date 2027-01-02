import 'server-only';
import postgres from 'postgres';
import type { AppFunction } from '@/lib/db/types';
import { sharedVersion } from '@almash/kit/db';
import { viewKey } from './view-as';
import { VIEW_ONLY } from '@/lib/view-as';

// The one module that imports the database driver. The site's role may only execute functions in schema app
// (db/migrations/0013_staff_door.sql), so every read and write is a function call by name.
type Sql = ReturnType<typeof postgres>;
let pool: Sql | null = null;

function db(): Sql {
  if (!pool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    pool = postgres(url, { max: Number(process.env.DB_POOL ?? 10), idle_timeout: 30, connect_timeout: 5, prepare: true, onnotice: () => {}, connection: { application_name: 'zillions-web' } });
  }
  return pool;
}

const NAME = /^_?[a-z][a-z0-9_]{1,61}$/;
// argument names may be one letter (the kit's functions take `p jsonb`)
const ARG = /^[a-z][a-z0-9_]{0,62}$/;
export type JsonArg = { readonly [k: string]: unknown } | readonly unknown[];
export type Arg = string | number | boolean | null | undefined | Date | JsonArg;

/** One statement. While an Admin views a customer's account (src/server/view-as.ts) it runs in a READ ONLY transaction:
 *  the database itself refuses every change, whatever the page or route tries. */
async function run(text: string, args: Arg[]) {
  const values = args.map((a) => (a === undefined ? null : a)) as never[];
  if (!(await viewKey())) return db().unsafe(text, values);
  return db().begin('read only', (tx) => tx.unsafe(text, values));
}

/** select app.<fn>($1, ...) as r. The name must be a function of the generated list (src/lib/db/types.ts), so a call to a
 *  function that no migration makes fails the type check. Parameters go untyped, so Postgres types them from the function's signature. */
export async function call<T = unknown>(fn: AppFunction, ...args: Arg[]): Promise<T> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await run(`select app.${fn}(${ph}) as r`, args);
  return (rows[0] as unknown as { r: T } | undefined)?.r as T;
}

/** The one write a view makes: its own end. */
export async function callOutsideView<T>(fn: Extract<AppFunction, 'view_as_end'>, key: string): Promise<T> {
  const rows = await db().unsafe(`select app.${fn}($1) as r`, [key] as never[]);
  return (rows[0] as unknown as { r: T }).r;
}

/** select * from app.<fn>(...): for functions that return a table (an array of rows, empty when nothing is due). */
export async function callRows<T = unknown>(fn: AppFunction, ...args: Arg[]): Promise<T[]> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const ph = args.map((_, i) => `$${i + 1}`).join(', ');
  const rows = await run(`select * from app.${fn}(${ph})`, args);
  return [...rows] as unknown as T[];
}

/** select app.<fn>(name => $1, ...): named arguments, for the kit modules that call functions by parameter name
 *  (kit esign). Names are checked the same way as the function name. */
export async function callNamed<T = unknown>(fn: AppFunction, args: Record<string, Arg> = {}): Promise<T> {
  if (!NAME.test(fn)) throw new Error(`bad function name: ${fn}`);
  const keys = Object.keys(args);
  for (const k of keys) if (!ARG.test(k)) throw new Error(`bad argument name: ${k}`);
  const ph = keys.map((k, i) => `${k} => $${i + 1}`).join(', ');
  const rows = await run(`select app.${fn}(${ph}) as r`, keys.map((k) => args[k]));
  return (rows[0] as unknown as { r: T } | undefined)?.r as T;
}

/** The field a check of one column refused, in words: Postgres names such a check table_column_check. */
function refusedField({ table, constraint }: { table?: string; constraint?: string }): string | null {
  const column = table && constraint?.startsWith(`${table}_`) ? /^([a-z][a-z_]*?)_check\d*$/.exec(constraint.slice(table.length + 1))?.[1] : undefined;
  if (!column) return null;
  const words = column.replace(/_(cents|bps)$/, '').replace(/_pct$/, '_percent').replace(/(^|_)url$/, '$1link').replaceAll('_', ' ');
  return words[0]!.toUpperCase() + words.slice(1);
}

/** The database's refusal as a plain sentence (the functions raise with wording meant for people). */
export function dbMessage(e: unknown): string {
  const m = (e as { message?: string })?.message ?? '';
  const code = (e as { code?: string })?.code ?? '';
  // raised by a function of ours (Postgres names the routine), whatever code it gave, or by one of the codes only ours use
  if (m && (['42501', '22023', 'P0001', 'P0002', '42883'].includes(code) || (e as { routine?: string })?.routine === 'exec_stmt_raise')) return m;
  if (code === '25006') return VIEW_ONLY;   // a read only transaction: an Admin views this account
  if (code === '23505') return 'That already exists.';
  if (code === '23514') return `${refusedField(e as { table?: string; constraint?: string }) ?? 'A value'} is not in the allowed form.`;
  if (code === '23503') return 'That refers to something that does not exist.';
  return 'Something went wrong. Try again.';
}

/** A small time cache with a last-good copy: a failed refresh keeps serving the previous value. */
const cache = new Map<string, { at: number; seen: number; value: unknown }>();
export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key), seen = sharedVersion();
  if (hit && hit.seen === seen && Date.now() - hit.at < ttlMs) return hit.value as T;
  try { const value = await load(); cache.set(key, { at: Date.now(), seen, value }); return value; }
  catch (e) { if (hit) return hit.value as T; throw e; }
}
export const clearCache = (key?: string) => { if (key) cache.delete(key); else cache.clear(); };
