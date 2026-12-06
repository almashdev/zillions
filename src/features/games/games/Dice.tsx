"use client";

import { useEffect, useRef, useState } from "react";
import { dieFace, type GameProps } from "../rules";

// Dice roll (ported, see db/migrations/0016_r1_finish.sql): two dice tumble and settle. Every roll wins the prize the
// database drew. With reduced motion they land at once.
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function Die({ n, rolling }: { n: number; rolling: boolean }) {
  return (
    <span role="img" aria-label={`A die showing ${n}`} className={`grid grid-cols-3 gap-1 w-20 h-20 p-3 bg-white border-4 border-brand-black ${rolling ? "motion-safe:animate-spin" : ""}`}>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={`rounded-full ${PIPS[n]!.includes(i) ? "bg-brand-red" : ""}`} />)}
    </span>
  );
}
export default function Dice({ prize, reduced, onReveal }: GameProps) {
  const [faces, setFaces] = useState<[number, number]>([1, 6]);
  const [state, setState] = useState<"idle" | "rolling" | "done">("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function roll() {
    if (state !== "idle") return;
    const end: [number, number] = [dieFace(Math.random), dieFace(Math.random)];
    if (reduced) { setFaces(end); setState("done"); timers.current.push(setTimeout(onReveal, 700)); return; }
    setState("rolling");
    for (let i = 0; i < 12; i++) timers.current.push(setTimeout(() => setFaces([dieFace(Math.random), dieFace(Math.random)]), i * 110));
    timers.current.push(setTimeout(() => { setFaces(end); setState("done"); }, 12 * 110 + 60));
    timers.current.push(setTimeout(onReveal, 12 * 110 + 1500));
  }
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="flex gap-5"><Die n={faces[0]} rolling={state === "rolling"} /><Die n={faces[1]} rolling={state === "rolling"} /></div>
      <p className="font-body text-sm text-center min-h-10" aria-live="polite">
        {state === "done" ? <>You rolled {faces[0]} and {faces[1]}. Your prize: <strong>{prize}</strong>.</> : state === "rolling" ? "Rolling." : "Roll the dice. Every roll wins."}
      </p>
      <button data-bm="primary" type="button" onClick={roll} disabled={state !== "idle"} className="h-12 px-8 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">Roll the dice</button>
    </div>
  );
}
