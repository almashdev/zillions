"use client";

import { useEffect, useRef, useState } from "react";
import { coinFlip, type CoinSide, type GameProps } from "../rules";

// Coin flip (ported, see db/migrations/0016_r1_finish.sql): call heads or tails, the coin spins and lands. Right call
// or not, the prize is the one the database drew. With reduced motion it lands at once.
export default function Coin({ prize, reduced, onReveal }: GameProps) {
  const [call, setCall] = useState<CoinSide | null>(null);
  const [side, setSide] = useState<CoinSide | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function flip(c: CoinSide) {
    if (call) return;
    const s = coinFlip(Math.random);
    setCall(c);
    timers.current.push(setTimeout(() => setSide(s), reduced ? 50 : 1700));
    timers.current.push(setTimeout(onReveal, reduced ? 700 : 3000));
  }
  const spinning = call !== null && side === null && !reduced;
  const face = "absolute inset-0 rounded-full grid place-content-center text-center text-white font-display text-4xl tracking-widest [backface-visibility:hidden]";
  const button = "h-12 px-6 font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
  return (
    <div className="flex flex-col items-center gap-4">
      <div aria-hidden="true" className="relative w-32 h-32 [transform-style:preserve-3d] transition-transform ease-out"
        style={{ transitionDuration: spinning ? "1700ms" : "600ms", transform: spinning ? "rotateY(1800deg)" : side === "tails" ? "rotateY(180deg)" : "rotateY(0deg)" }}>
        <span className={`${face} bg-brand-red`}>Z<small className="block font-subheading text-xs">Heads</small></span>
        <span className={`${face} bg-brand-black [transform:rotateY(180deg)]`}>&#9733;<small className="block font-subheading text-xs">Tails</small></span>
      </div>
      <p className="font-body text-sm text-center min-h-10" aria-live="polite">
        {side ? <>It landed on {side}. {side === call ? "Good call." : "Not this time, but you still win."} Your prize: <strong>{prize}</strong>.</> : call ? `You called ${call}. Flipping.` : "Call it: heads or tails?"}
      </p>
      <div className="flex gap-3">
        <button data-bm="primary" type="button" onClick={() => flip("heads")} disabled={call !== null} className={`${button} bg-brand-red text-white`}>Heads</button>
        <button type="button" onClick={() => flip("tails")} disabled={call !== null} className={`${button} border border-brand-black`}>Tails</button>
      </div>
    </div>
  );
}
