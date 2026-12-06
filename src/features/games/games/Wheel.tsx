"use client";

import { useMemo, useRef, useState } from "react";
import { play as sfx } from "@almash/kit/fx";
import type { GameProps } from "../rules";

// Spin the wheel: one slice for each prize of the table, red and black like the brand. The database already drew the
// prize; the wheel turns five times and stops inside the slice that shows it (ticks as it passes each slice).
export default function Wheel({ prize, prizes, reduced, onReveal }: GameProps & { prizes?: string[] }) {
  const slices = useMemo(() => {
    const base = prizes && prizes.length ? prizes : [prize];
    const out: string[] = [];
    while (out.length < 8) out.push(...base);
    return out.slice(0, Math.max(8, base.length));
  }, [prizes, prize]);
  const size = 360 / slices.length;
  const [deg, setDeg] = useState(0);
  const [state, setState] = useState<"idle" | "spinning" | "done">("idle");
  const doneRef = useRef(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);
  const finish = () => { if (doneRef.current) return; doneRef.current = true; if (tick.current) clearInterval(tick.current); setState("done"); setTimeout(onReveal, reduced ? 400 : 900); };
  function spin() {
    if (state !== "idle") return;
    const idx = Math.max(0, slices.indexOf(prize)), wobble = (crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32 - 0.5) * size * 0.6;
    setState("spinning");
    setDeg(360 * 5 - (idx * size + size / 2) + wobble);
    if (reduced) { setTimeout(finish, 50); return; }
    // a tick every slice that passes (the easing slows down, so the ticks space out the same way)
    let n = 0; const total = slices.length * 5 + idx;
    tick.current = setInterval(() => { n++; sfx("tick"); if (n >= total) { if (tick.current) clearInterval(tick.current); } }, 60);
    setTimeout(finish, 4600);
  }
  const arc = (i: number) => {
    const a0 = ((i * size - 90) * Math.PI) / 180, a1 = (((i + 1) * size - 90) * Math.PI) / 180;
    return `M100,100 L${100 + 96 * Math.cos(a0)},${100 + 96 * Math.sin(a0)} A96,96 0 0,1 ${100 + 96 * Math.cos(a1)},${100 + 96 * Math.sin(a1)} Z`;
  };
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-56 h-56">
        <span aria-hidden="true" className="absolute left-1/2 -top-2 -ml-3 z-10 w-0 h-0 border-x-[12px] border-x-transparent border-t-[20px] border-t-brand-black" />
        <svg viewBox="0 0 200 200" role="img" aria-label={`A prize wheel with ${new Set(slices).size} prizes: ${[...new Set(slices)].join(", ")}`}>
          <g onTransitionEnd={finish} style={{ transformOrigin: "100px 100px", transform: `rotate(${deg}deg)`, transition: reduced || state === "idle" ? "none" : "transform 4.4s cubic-bezier(0.12, 0.6, 0.1, 1)" }}>
            <circle cx="100" cy="100" r="99" fill="#0a0a0a" />
            {slices.map((s, i) => (
              <g key={i}>
                <path d={arc(i)} fill={i % 2 ? "#0a0a0a" : "#cc0000"} stroke="#fff" strokeWidth="0.8" />
                <text x="100" y="32" transform={`rotate(${i * size + size / 2} 100 100)`} textAnchor="middle" fontSize={s.length > 8 ? 8 : 10} fontWeight="800" fill="#fff" fontFamily="inherit">{s.replace(/ off.*/i, "")}</text>
              </g>
            ))}
            <circle cx="100" cy="100" r="15" fill="#fff" stroke="#0a0a0a" strokeWidth="3" />
          </g>
        </svg>
      </div>
      <p className="font-body text-sm text-center min-h-5" aria-live="polite">{state === "spinning" ? "Spinning..." : state === "done" ? <>It stopped on <b>{prize}</b></> : ""}</p>
      <button data-bm="primary" type="button" onClick={spin} disabled={state !== "idle"} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">Spin the wheel</button>
    </div>
  );
}
