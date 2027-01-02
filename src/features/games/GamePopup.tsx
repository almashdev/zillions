"use client";

import { AppleRelayNote } from "@almash/kit/forms/relay-note"
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { Problems, type LeadResult } from "@/features/forms/lead";
import { MuteButton, buzz, confetti, play as sfx } from "@almash/kit/fx";
import { COOKIE_KEY } from "@/features/layout/CookieBanner";
import { GAME_KINDS, GAME_TITLE, type GameKind } from "./rules";

const Coin = dynamic(() => import("./games/Coin"));
const Dice = dynamic(() => import("./games/Dice"));
const Jar = dynamic(() => import("./games/Jar"));
const Scratch = dynamic(() => import("./games/Scratch"));
const Wheel = dynamic(() => import("./games/Wheel"));

// The discount game for visitors who browse (ported, see db/migrations/0009_leads_games.sql). The prize is drawn by the database before
// the game shows; the game only reveals it. Six games, one chosen per visitor: spin the wheel, scratch the card, pick
// a cup, flip the coin, roll the dice, guess the cookies in the jar. Claiming needs a first name and an email; the marketing box starts unticked. Shown once a day after three page
// views as one small line; the game opens when the visitor presses Play. Never on the cart, checkout or account pages, and it can always be closed.
interface Play { ok: boolean; token?: string; kind?: GameKind; prize?: { label: string }; prizes?: string[]; valid_days?: number }
// REQ-092: the games take turns. The server picks the prize; which game shows it is this browser's next one, never the same twice in a row.
const LAST_KEY = "zil-game-last";
const nextKind = (): GameKind => { try { const i = GAME_KINDS.indexOf((localStorage.getItem(LAST_KEY) ?? "") as GameKind); const k = GAME_KINDS[(i + 1 + (crypto.getRandomValues(new Uint8Array(1))[0]! % 2)) % GAME_KINDS.length]!; localStorage.setItem(LAST_KEY, k); return k; } catch { return "wheel"; } };
const SEEN_KEY = "zil-game-day";
const QUIET = /^\/(cart|checkout|order|q|sizes|review|account|sign|document|meet|calendar|po|investor|partner|notifications|shop|staff|admin|unsubscribe)(\/|$)/;
const today = () => new Date().toISOString().slice(0, 10);

export function GamePopup() {
  const pathname = usePathname();
  const [play, setPlay] = useState<Play | null>(null);
  const [stage, setStage] = useState<"closed" | "offer" | "invite" | "playing" | "won" | "claimed">("closed");
  const [form, setForm] = useState({ first_name: "", email: "", phone: "", marketing: false });
  const [result, setResult] = useState<LeadResult | null>(null);
  const [claim, setClaim] = useState<{ code: string; prize: string; expires: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);


  useEffect(() => {
    if (stage !== "closed" || QUIET.test(pathname)) return;
    let views = 0; // one notice at a time: the game waits for the cookie choice, whose bar would cover its buttons
    try { if (localStorage.getItem(SEEN_KEY) === today() || !localStorage.getItem(COOKIE_KEY)) return; views = Number(sessionStorage.getItem("zil-views") ?? 0); } catch { return; }
    if (views < 3) return;
    const t = setTimeout(() => {
      fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "start", path: pathname }) })
        .then((r) => r.json())
        .then((d: Play) => { if (d.ok && d.token) { setPlay({ ...d, kind: nextKind() }); setStage("offer"); } else { try { localStorage.setItem(SEEN_KEY, today()); } catch { /* storage off */ } } })
        .catch(() => {});
    }, 4000);
    return () => clearTimeout(t);
  }, [pathname, stage]);

  useEffect(() => { if (stage !== "closed" && stage !== "offer") dialog.current?.focus(); }, [stage]);
  // the win: a sound, a short buzz and a burst of confetti (kit fx: muted with the sound switch, none with reduced motion)
  useEffect(() => { if (stage === "won") { sfx("reveal"); buzz(24); confetti({ colors: ["#cc0000", "#ff4d4d", "#ffffff", "#0a0a0a"], count: 80, y: 0.55 }); } }, [stage]);

  const close = () => { try { localStorage.setItem(SEEN_KEY, today()); } catch { /* storage off */ } setStage("closed"); setPlay(null); };
  const reveal = () => { setStage("playing"); setTimeout(() => setStage("won"), play?.kind === "wheel" ? 2600 : 900); };

  const edit = (v: Partial<typeof form>) => { setForm({ ...form, ...v }); setResult(null); };

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setResult(null);
    try {
      const res = await fetch("/api/game", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: play?.token, ...form }) });
      const d = (await res.json()) as LeadResult & { code?: string; prize?: string; expires?: string };
      if (d.ok && d.code) { setClaim({ code: d.code, prize: d.prize ?? "", expires: d.expires ?? "" }); setStage("claimed"); try { localStorage.setItem(SEEN_KEY, today()); } catch { /* storage off */ } }
      else setResult({ ...d, ok: false });
    } catch { setResult({ ok: false, message: "You seem to be offline. Check your connection and try again." }); }
    setBusy(false);
  }

  if (stage === "closed" || !play) return null;
  const reduced = typeof window !== "undefined" && (window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "reduced");
  const input = "w-full h-11 px-3 border border-brand-grey-dark font-body text-base text-brand-black";
  if (stage === "offer") return (
    <section data-ak-card="" data-ak-kind="game" aria-label="Discount game" onKeyDown={(e) => { if (e.key === "Escape") close(); }} className="flex w-[min(24rem,calc(100vw-2rem))] items-center gap-2 border-l-4 border-brand-red bg-white py-2 pl-4 pr-1 shadow-xl">
      <p className="min-w-0 flex-1 font-body text-sm text-brand-black"><b>Win a discount.</b> One play, every play wins.</p>
      <button type="button" data-bm="primary" onClick={() => { sfx("tap"); setStage("invite"); }} className="h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Play</button>
      <button type="button" onClick={close} aria-label="No thanks, hide the game" className="h-11 w-11 flex-shrink-0 text-2xl leading-none">&times;</button>
    </section>
  );
  // a phone held sideways is short: the words stand beside the game, so its buttons are on the screen
  const side = play.kind && (stage === "invite" || stage === "playing") ? "short:grid short:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] short:items-center short:gap-x-6" : "";
  return (
    <div data-ak-card="" data-ak-kind="game" className="w-[min(28rem,calc(100vw-2rem))] short:w-[min(42rem,calc(100vw-2rem))]" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div onClickCapture={(e) => { if ((e.target as HTMLElement).closest("button:not([aria-label])")) { sfx("tap"); buzz(8); } }} ref={dialog} role="dialog" aria-modal="false" aria-labelledby="game-title" tabIndex={-1} className={`bg-white w-full p-6 tight:p-4 relative outline-none max-h-[calc(100dvh-6rem)] short:max-h-[calc(100dvh-1.5rem)] overflow-y-auto shadow-xl ${side}`}>
        <div className="absolute top-2 right-2 flex items-center gap-1"><MuteButton />
          <button onClick={close} aria-label="Close the game" className="w-11 h-11 text-2xl leading-none">&times;</button></div>
        <div><p className="label-red mb-5 short:mb-1">Every play wins</p>
        <h2 id="game-title" className="font-display text-4xl tight:text-3xl tracking-widest mb-3 tight:mb-1">
          {stage === "claimed" ? "Your code" : stage === "won" ? "You won" : GAME_TITLE[play.kind ?? "wheel"]}
        </h2>
        {(stage === "invite" || stage === "playing") && <p className="font-body text-sm mb-4 tight:mb-2">Play once for a discount on your first order. Prizes: {play.prizes?.join("; ")}.</p>}</div>

        {(stage === "invite" || stage === "playing") && (
          <div className={`min-w-0 short:pt-10 ${play.kind === "wheel" || play.kind === "jar" ? "tight:[zoom:0.75]" : ""}`}>
            {play.kind === "wheel" && <Wheel prize={play.prize?.label ?? ""} prizes={play.prizes} reduced={reduced} onReveal={() => setStage("won")} />}
            {play.kind === "scratch" && <Scratch prize={play.prize?.label ?? ""} reduced={reduced} onReveal={() => setStage("won")} />}
            {play.kind === "coin" && <Coin prize={play.prize?.label ?? ""} reduced={reduced} onReveal={() => setStage("won")} />}
            {play.kind === "jar" && <Jar prize={play.prize?.label ?? ""} reduced={reduced} onReveal={() => setStage("won")} />}
            {play.kind === "dice" && <Dice prize={play.prize?.label ?? ""} reduced={reduced} onReveal={() => setStage("won")} />}
            {play.kind === "cups" && (
              <div className="grid grid-cols-3 gap-3">
                {[1, 2, 3].map((n) => (
                  <button key={n} onClick={reveal} disabled={stage === "playing"} aria-label={`Cup ${n}`} className="h-24 bg-brand-black text-white font-display text-3xl tracking-widest hover:bg-brand-red disabled:opacity-60">{n}</button>
                ))}
              </div>
            )}
          </div>
        )}

        {stage === "won" && (
          <form noValidate onSubmit={send} className="flex flex-col gap-3">
            <p className="font-body" role="status"><strong>{play.prize?.label}.</strong> Tell us where to send your code. It is valid for {play.valid_days} days and works once.</p>
            <label className="block"><span className="block label-red mb-1">First name</span><input className={input} name="first_name" autoComplete="given-name" value={form.first_name} onChange={(e) => edit({ first_name: e.target.value })} /></label>
            <label className="block"><span className="block label-red mb-1">Email</span><input id="rl-gamepopup" className={input} name="email" type="email" autoComplete="email" value={form.email} onChange={(e) => edit({ email: e.target.value })} /></label><AppleRelayNote inputId="rl-gamepopup" className="font-body text-xs text-brand-grey-dark" />
            <label className="block"><span className="block label-red mb-1">Mobile (optional)</span><input className={input} name="phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => edit({ phone: e.target.value })} /></label>
            <label className="flex gap-2 items-start font-body text-sm"><input type="checkbox" className="mt-1 w-4 h-4" checked={form.marketing} onChange={(e) => edit({ marketing: e.target.checked })} /><span>Send me Zillions news and offers by email. I can unsubscribe at any time.</span></label>
            <Problems result={result} />
            <button data-bm="primary" type="submit" disabled={busy} className="h-12 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">{busy ? "Sending" : "Send my code"}</button>
          </form>
        )}

        {stage === "claimed" && claim && (
          <div className="flex flex-col gap-3" role="status">
            <p className="font-body">{claim.prize}. We also emailed it to you.</p>
            <p className="border-2 border-dashed border-brand-red bg-brand-grey text-center font-display text-4xl tracking-[0.3em] py-4">{claim.code}</p>
            <p className="font-body text-sm">Enter it at checkout. It works until {claim.expires}.</p>
            <a data-bm="primary" href="/catalog" className="h-12 flex items-center justify-center bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Start your order</a>
          </div>
        )}
      </div>
    </div>
  );
}
