"use client";

import { useEffect, useRef, useState } from "react";
import { play as sfx } from "@almash/kit/fx";
import type { GameProps } from "../rules";

// Scratch the card: a layer of black screen-print ink over the prize. Wipe it away with a finger or the mouse (a bit
// under half of it shows the prize) or press "Reveal it for me" (keyboard and screen readers). Strokes are joined lines,
// so a fast swipe leaves no gaps. The prize is the one the database drew; the card only shows it.
export default function Scratch({ prize, reduced, onReveal }: GameProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  const down = useRef(false);
  const moves = useRef(0);
  const shown = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
    const x = c.getContext("2d");
    if (!x) return;
    x.scale(dpr, dpr);
    // the ink: near-black with a halftone of red dots, like a pull from the press
    x.fillStyle = "#0a0a0a"; x.fillRect(0, 0, r.width, r.height);
    for (let yy = 8; yy < r.height; yy += 16) for (let xx = (yy / 16) % 2 ? 16 : 8; xx < r.width; xx += 16) { x.fillStyle = "rgba(204,0,0,0.5)"; x.beginPath(); x.arc(xx, yy, 2.4, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = "#fff"; x.font = "700 18px system-ui, sans-serif"; x.textAlign = "center";
    x.fillText("SCRATCH HERE", r.width / 2, r.height / 2 + 6);
  }, []);

  function reveal() {
    if (shown.current) return;
    shown.current = true;
    setGone(true);
    setTimeout(onReveal, reduced ? 500 : 900);
  }
  function scratch(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!down.current || shown.current) return;
    const c = canvas.current!, x = c.getContext("2d")!;
    const r = c.getBoundingClientRect();
    x.globalCompositeOperation = "destination-out";
    x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = 36;
    const px = e.clientX - r.left, py = e.clientY - r.top, from = last.current ?? { x: px, y: py };
    x.beginPath(); x.moveTo(from.x, from.y); x.lineTo(px, py); x.stroke();
    last.current = { x: px, y: py };
    if (++moves.current % 6 === 0) sfx("tick");
    if (moves.current % 8 === 0) {
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let clear = 0, n = 0;
      for (let i = 3; i < d.length; i += 4 * 32) { n++; if (d[i] === 0) clear++; }
      if (clear / n > 0.4) reveal();
    }
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative w-full h-36 tight:h-28 select-none touch-none overflow-hidden border-2 border-brand-black bg-brand-grey grid place-items-center text-center">
        <p className="font-display text-4xl tracking-widest text-brand-red m-0 px-2" aria-hidden={!gone}>{prize}</p>
        <canvas ref={canvas} aria-hidden="true" className={`absolute inset-0 w-full h-full cursor-crosshair transition-opacity duration-300 ${gone ? "opacity-0 pointer-events-none" : ""}`}
          onPointerDown={(e) => { down.current = true; last.current = null; e.currentTarget.setPointerCapture(e.pointerId); scratch(e); }}
          onPointerMove={scratch} onPointerUp={() => { down.current = false; last.current = null; }} onPointerCancel={() => { down.current = false; last.current = null; }} />
      </div>
      <p className="font-body text-sm text-center min-h-5" aria-live="polite">{gone ? <>You uncovered <b>{prize}</b></> : "Scratch the black ink to see your prize."}</p>
      <button type="button" onClick={reveal} disabled={gone} className="h-11 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60">Reveal it for me</button>
    </div>
  );
}
