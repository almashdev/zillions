"use client";

import Link from "next/link";
import { SignOutForm } from "@/features/uploads/SignOutForm";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import type { NavItem } from "./nav";

const LINK = "zil-nav__a inline-flex items-center min-h-11 hover:text-brand-red-on-dark aria-[current=page]:text-brand-red-on-dark aria-[current=page]:underline underline-offset-8 decoration-2";
/** The staff menu: the role's main items in the bar on a wide screen, everything else by group behind More. On a phone one Menu
 *  button opens all of it. The print shop portal has the same menu with its own pages. Escape, a tap outside and opening a page close it. */
export function StaffMenu({ main, groups, who, root = "/staff", label = "Staff", signOut = "/sso/logout" }: { who: string; main: NavItem[]; groups: Array<{ label: string; items: NavItem[] }>; root?: string; label?: string; signOut?: string }) {
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null); // the page it was opened on, so opening another page closes it
  const shown = open === path;
  const box = useRef<HTMLElement>(null), btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!shown) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); btn.current?.focus(); } };
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [shown]);
  const on = (href: string) => (path === href || (href !== root && path.startsWith(`${href}/`)) ? ("page" as const) : undefined);
  const link = ([href, label]: NavItem) => <Link key={href} href={href} className={LINK} aria-current={on(href)} onClick={() => setOpen(null)}>{label}</Link>;
  const inMore = groups.flatMap((g) => g.items).find(([h]) => on(h));
  return (
    <nav ref={box} aria-label={label} className="zil-nav flex items-center gap-x-5 font-subheading text-sm uppercase tracking-widest">
      <div className="hidden lg:flex items-center gap-x-5">{main.map(link)}</div>
      <button ref={btn} type="button" aria-expanded={shown} aria-controls="staff-more" onClick={() => setOpen(shown ? null : path)} className="inline-flex items-center gap-2 min-h-11 px-3 border border-white/60 uppercase tracking-widest hover:border-brand-red-on-dark hover:text-brand-red-on-dark">
        <span className="lg:hidden inline-flex items-center gap-2">{shown ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}Menu</span>
        <span className={`hidden lg:inline-flex items-center gap-1 ${inMore ? "text-brand-red-on-dark" : ""}`}>{inMore ? inMore[1] : "More"}<ChevronDown size={16} aria-hidden className={shown ? "rotate-180" : ""} /></span>
      </button>
      <div id="staff-more" hidden={!shown} className="zil-more absolute left-0 right-0 top-full z-40 bg-brand-black text-white border-t border-white/20 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-4">
          <section className="lg:hidden col-span-2 sm:col-span-3 border-b border-white/20 pb-3"><h2 className="sr-only">Main</h2><div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6">{main.map(link)}</div></section>
          {groups.map((g) => <section key={g.label} className="flex flex-col min-w-0"><h2 className="font-body text-xs normal-case tracking-normal text-white/70 mb-1">{g.label}</h2>{g.items.map(link)}</section>)}
          <SignOutForm action={signOut} className="sm:hidden col-span-2 border-t border-white/20 pt-2 flex items-center justify-between gap-3 font-body text-sm normal-case tracking-normal"><span className="truncate">{who}</span><button className="underline min-h-11 whitespace-nowrap">Sign out</button></SignOutForm>
        </div>
      </div>
    </nav>
  );
}
