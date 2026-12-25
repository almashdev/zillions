import { useId } from "react";
import { CANVAS, draw, printBox, sideOf, type GarmentSide } from "@/lib/garments";

export interface GarmentArtwork { src: string; place: string }
interface Props {
  type: string;
  /** The hex of the chosen colour. */
  colour: string;
  side?: GarmentSide;
  /** The customer's pictures, each fitted inside the print box of its place when that place is on this side. */
  artwork?: GarmentArtwork[];
  /** The place the red area marks, for the phone app, which draws it itself. */
  place?: string;
  /** What a screen reader says. Left out, the picture is decoration beside a text that names the product. */
  label?: string;
  className?: string;
  /** More to draw on the garment, in canvas units. */
  children?: React.ReactNode;
}

/** The product in its colour, from our own drawings (src/lib/garments). Works on the server and in the browser. */
export function GarmentPicture({ type, colour, side = "front", artwork, label, className = "block h-full w-full", children }: Props) {
  const id = useId();
  return (
    <svg viewBox={`0 0 ${CANVAS} ${CANVAS}`} className={className} focusable="false" data-garment={type} data-side={side} data-colour={colour} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      {draw(type, side, colour).map((s, i) => {
        const g = s.gradient;
        if (!g) return <path key={i} d={s.d} fill={s.fill ?? "none"} stroke={s.stroke} strokeWidth={s.width} strokeDasharray={s.dash} strokeLinecap="round" strokeLinejoin="round" opacity={s.opacity} />;
        const stops = g.stops.map(([o, a], n) => <stop key={n} offset={o} stopColor={g.color} stopOpacity={a} />), key = `${id}${i}`;
        return (
          <g key={i}>
            {g.round ? <radialGradient id={key} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform={`matrix(${g.round.matrix.join(" ")})`}>{stops}</radialGradient>
              : <linearGradient id={key} gradientUnits="userSpaceOnUse" x1={g.from![0]} y1={g.from![1]} x2={g.to![0]} y2={g.to![1]}>{stops}</linearGradient>}
            <path d={s.d} fill={`url(#${key})`} />
          </g>
        );
      })}
      {artwork?.map((a) => {
        const b = sideOf(type, a.place) === side ? printBox(type, a.place) : null;
        return b ? <image key={a.place} href={a.src} x={b.x} y={b.y} width={b.w} height={b.h} preserveAspectRatio="xMidYMid meet" transform={b.turn ? `rotate(${b.turn} ${b.x + b.w / 2} ${b.y + b.h / 2})` : undefined} /> : null;
      })}
      {children}
    </svg>
  );
}

/** The same picture as a file (/garment), for a page with many: the browser loads each drawing once, when it comes near the
 *  screen, and the page itself stays small. More to draw goes on top, in canvas units. */
export function GarmentFile({ type, colour, side = "front", label, className = "", eager = false, place, children }: Omit<Props, "artwork"> & { eager?: boolean }) {
  const ink = /^#[0-9a-f]{6}$/i.test(colour) ? colour.slice(1).toLowerCase() : "f2f2f2";   // an imported product can come without its colour
  return (
    <span className={`relative block aspect-square w-full ${className}`} data-garment={type} data-side={side} data-colour={colour} data-place={place} {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}>
      <img src={`/garment/${type}.${side}.${ink}.svg`} alt="" width={CANVAS} height={CANVAS} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" className="absolute inset-0 h-full w-full" />
      {children ? <svg viewBox={`0 0 ${CANVAS} ${CANVAS}`} className="absolute inset-0 h-full w-full" focusable="false">{children}</svg> : null}
    </span>
  );
}
