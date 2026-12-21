"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { jarCookies, jarRound, jarVerdict } from "@almash/kit/games/play";
import type { GameProps } from "../rules";

// Cookie jar (almash REQ-111): pick one of three guesses of how many cookies are in the jar. The count
// runs up and the prize shows. Right guess or not, the prize is the one the database drew. With reduced motion the count shows at once.
export default function Jar({ prize, reduced, onReveal }: GameProps) {
  const round = useMemo(() => jarRound(Math.random), []);
  const cookies = useMemo(() => jarCookies(round.count, Math.random), [round.count]);
  const [guess, setGuess] = useState<number | null>(null);
  const [shown, setShown] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  function pick(g: number) {
    if (guess !== null) return;
    setGuess(g);
    if (reduced) { setShown(round.count); timers.current.push(setTimeout(onReveal, 700)); return; }
    const step = Math.max(1, Math.ceil(round.count / 24));
    for (let n = step, at = 0; ; n += step, at += 45) {
      const v = Math.min(n, round.count);
      timers.current.push(setTimeout(() => setShown(v), 400 + at));
      if (v >= round.count) { timers.current.push(setTimeout(onReveal, 400 + at + 1200)); break; }
    }
  }
  const done = guess !== null && shown >= round.count;
  const verdict = guess === null ? null : jarVerdict(guess, round.count);
  const button = "h-12 flex-1 min-w-0 font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
  return (
    <div className="flex flex-col items-center gap-4">
      <div aria-hidden="true" className="relative w-[150px] h-[190px] mt-1">
        <span className="absolute left-3.5 right-3.5 top-0 h-[22px] bg-brand-black rounded-md z-[2] transition-transform ease-out duration-300"
          style={{ transform: guess !== null ? "translate(34px, -20px) rotate(18deg)" : undefined }} />
        <span className="absolute inset-x-0 top-5 bottom-0 border-4 border-brand-black bg-white overflow-hidden rounded-t-[14px] rounded-b-[22px]">
          {cookies.map((c, i) => (
            <span key={i} className="absolute w-[17px] h-[17px] rounded-full bg-[#b8793a] border border-[#6b3f17]"
              style={{ left: `${c.x}%`, bottom: `${c.y}%`, opacity: guess === null || i < shown ? 1 : 0.55, transform: `translate(-50%, 0) rotate(${c.turn}deg)` }} />
          ))}
        </span>
        {guess !== null ? <b className="absolute -right-1.5 -bottom-1.5 min-w-12 px-2.5 py-1 text-center bg-brand-black text-white rounded-full font-display text-xl tabular-nums z-[3]" data-testid="jar-count">{shown}</b> : null}
      </div>
      <p className="font-body text-sm text-center min-h-10" aria-live="polite">
        {done ? <>{verdict === "spot" ? "Spot on! " : verdict === "close" ? "So close! " : "Not quite, but "}There were {round.count} cookies. You win <strong>{prize}</strong>.</>
          : guess !== null ? "Counting the cookies." : "How many cookies are in the jar? Every guess wins a prize."}
      </p>
      <div className="flex gap-3 w-full">
        {round.choices.map((g, i) => (
          <button key={g} type="button" onClick={() => pick(g)} disabled={guess !== null} data-bm={i === 0 ? "primary" : undefined}
            className={`${button} ${i === 0 ? "bg-brand-red text-white" : "border border-brand-black"}`}>{g}</button>
        ))}
      </div>
    </div>
  );
}
