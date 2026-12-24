import { CANVAS, printBox, sideOf } from "@/lib/garments";
import { GarmentPicture } from "./GarmentPicture";

// A garment with a stand-in for the customer's logo in the place it is printed.
interface Props { type: string; colour: string; place?: string; ink?: string; stitched?: boolean; blank?: boolean; className?: string; label?: string;
  /** Drawn in the page itself, for the one picture that changes as the visitor chooses. Every other one is a file (/garment), loaded when it is near the screen. */
  live?: boolean;
  /** In the first screen of a page: loaded with it. */
  eager?: boolean }

function Logo({ type, place, ink, stitched }: { type: string; place: string; ink: string; stitched: boolean }) {
  const b = printBox(type, place);
  return b ? (
    <g transform={b.turn ? `rotate(${b.turn} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined}>
      <svg x={b.x} y={b.y} width={b.w} height={b.h} viewBox="0 0 120 120" preserveAspectRatio={b.h > b.w ? "xMidYMin meet" : "xMidYMid meet"}>
        <g fill={ink} stroke={ink} opacity="0.94">
          <path d="M60 4l7.2 14.6 16.1 2.3-11.6 11.4 2.7 16L60 40.7l-14.4 7.6 2.7-16-11.6-11.4 16.1-2.3z" stroke="none" />
          <text x="60" y="84" textAnchor="middle" stroke="none" fontSize="36" textLength="96" lengthAdjust="spacingAndGlyphs" style={{ fontFamily: "var(--font-bebas), sans-serif" }}>YOUR LOGO</text>
          <path d="M12 94h96" fill="none" strokeWidth="4" strokeDasharray={stitched ? "7 4" : undefined} />
        </g>
      </svg>
    </g>
  ) : null;
}

export function PrintedGarment({ type, colour, place = "front", ink = "#FFFFFF", stitched = false, blank = false, live = false, eager = false, className = "", label }: Props) {
  const side = blank ? "front" : sideOf(type, place), logo = blank ? null : <Logo type={type} place={place} ink={ink} stitched={stitched} />;
  if (live) return <GarmentPicture type={type} colour={colour} side={side} className={`block h-full w-full ${className}`} label={label}>{logo}</GarmentPicture>;
  return (
    <span className={`relative block aspect-square w-full ${className}`} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {/* eslint-disable-next-line @next/next/no-img-element -- our own drawing, already the right size */}
      <img src={`/garment/${type}.${side}.${colour.slice(1).toLowerCase()}.svg`} alt="" width={CANVAS} height={CANVAS} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" className="absolute inset-0 h-full w-full" />
      <svg viewBox={`0 0 ${CANVAS} ${CANVAS}`} className="absolute inset-0 h-full w-full" focusable="false">{logo}</svg>
    </span>
  );
}
