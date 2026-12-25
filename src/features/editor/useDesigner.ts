"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Canvas, FabricImage, FabricObject, PathProps } from "fabric";
import { CANVAS, garmentSvg, printBox, sideOf, type PrintBox } from "@/lib/garments";
import { fontStack, type Clip } from "@/lib/editor/assets";
import type { CartSide } from "@/lib/cart/cartStore";
import type { PrintLocation } from "@/types/database";
import "./fonts/fonts.css";

// The artwork layer of the designer. The garment is drawn by GarmentPicture under a clear Fabric canvas; the canvas holds only
// what the customer put on it. Every object knows the place it is printed on and stays on that place: another side hides it,
// never removes it. All positions are the middle of an object, in the 500 units of the garment drawing, and say so (originX and
// originY), so the default of the library can change without moving anyone's design.
export interface ArtInfo { place: PrintLocation; kind: "image" | "file" | "text" | "clip"; url?: string; name?: string; line?: boolean; /** Painted in the ink that shows on the garment, until someone picks a colour. */ auto?: boolean }
type Art = FabricObject & { art: ArtInfo };
/** `picture` is what the browser draws: the address of an SVG or a photo on this page, not the stored file. */
export type OnCanvas = ArtInfo & { picture?: string };
export interface Picked { place: PrintLocation; kind: ArtInfo["kind"]; text?: string; font?: string; colour?: string }

const MIDDLE = { originX: "center", originY: "center" } as const;
const KEEP = ["art"];
const HISTORY = 40, PREVIEW_PX = 1000, PRINT_PX = 2400;
const loadPicture = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("picture")); i.src = src; });
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
const esc = (s: string) => s.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** The card that stands for a file a browser cannot draw (AI, EPS, PDF, PSD). The file itself is kept as it was sent. */
const fileCard = (name: string): string => {
  const ext = (name.split(".").pop() ?? "file").toUpperCase().slice(0, 4), short = name.length > 24 ? `${name.slice(0, 14)}...${name.slice(-8)}` : name;
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 300 300"><rect x="4" y="4" width="292" height="292" rx="14" fill="#fff" stroke="#cc0000" stroke-width="5" stroke-dasharray="14 9"/><path d="M112 44h52l28 28v68h-80z" fill="#f5f5f5" stroke="#0a0a0a" stroke-width="5" stroke-linejoin="round"/><path d="M164 44v28h28" fill="none" stroke="#0a0a0a" stroke-width="5" stroke-linejoin="round"/><text x="152" y="120" font-family="Arial, sans-serif" font-weight="700" font-size="26" text-anchor="middle" fill="#cc0000">${esc(ext)}</text><text x="150" y="184" font-family="Arial, sans-serif" font-weight="700" font-size="19" text-anchor="middle" fill="#0a0a0a">${esc(short)}</text><text x="150" y="216" font-family="Arial, sans-serif" font-size="18" text-anchor="middle" fill="#404040">Your file is saved.</text><text x="150" y="240" font-family="Arial, sans-serif" font-size="18" text-anchor="middle" fill="#404040">It prints here, and you</text><text x="150" y="264" font-family="Arial, sans-serif" font-size="18" text-anchor="middle" fill="#404040">see a proof first.</text></svg>`);
};
async function send(blob: Blob, name: string, kind: "design" | "render"): Promise<string> {
  const form = new FormData(); form.append("file", blob, name); form.append("kind", kind);
  const r = await fetch("/api/upload", { method: "POST", body: form }), j = (await r.json().catch(() => ({}))) as { url?: string; message?: string };
  if (!r.ok || !j.url) throw new Error(j.message ?? "The picture of your design could not be saved.");
  return j.url;
}
const toBlob = (el: HTMLCanvasElement) => new Promise<Blob>((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error("The picture of your design could not be made."))), "image/png"));

/** A text whose words were all deleted: it prints nothing, so its side is not priced, and it goes when it is let go. */
const noWords = (o: Art & { text?: string }) => o.art?.kind === "text" && !o.text?.trim();

export function useDesigner(type: string, first: PrintLocation, ink: string) {
  const holder = useRef<HTMLDivElement>(null), canvas = useRef<Canvas | null>(null);
  const history = useRef<string[]>([]), quiet = useRef(false), placeRef = useRef(first), inkRef = useRef(ink);
  const [place, setPlaceState] = useState<PrintLocation>(first);
  const [art, setArt] = useState<OnCanvas[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [canUndo, setCanUndo] = useState(false), [ready, setReady] = useState(false);

  const objects = () => (canvas.current?.getObjects() ?? []) as Art[];
  const boxOf = useCallback((p: PrintLocation): PrintBox => printBox(type, p) ?? { x: 150, y: 150, w: 200, h: 200 }, [type]);

  const readPicked = useCallback(() => {
    const o = canvas.current?.getActiveObject() as (Art & { text?: string; fontFamily?: string }) | undefined;
    if (!o?.art) { setPicked(null); return; }
    placeRef.current = o.art.place; setPlaceState(o.art.place);
    setPicked({ place: o.art.place, kind: o.art.kind, text: o.text, font: o.fontFamily?.split(",")[0], colour: String((o.art.line ? o.stroke : o.fill) ?? "") });
  }, []);
  /** After every change: what is on which side, and one step of undo. */
  const changed = useCallback((keep = true) => {
    const c = canvas.current; if (!c || quiet.current) return;
    setArt(objects().filter((o) => !noWords(o)).map((o) => (o.art.kind === "image" ? { ...o.art, picture: (o as unknown as FabricImage).getSrc() } : o.art)));
    if (keep) { const now = JSON.stringify(c.toObject(KEEP)); if (now !== history.current.at(-1)) history.current = [...history.current, now].slice(-HISTORY); }
    setCanUndo(history.current.length > 1);
  }, []);
  /** Only the objects of the side in view show and can be touched. */
  const showSide = useCallback((p: PrintLocation) => {
    const c = canvas.current; if (!c) return;
    for (const o of objects()) { const on = sideOf(type, o.art.place) === sideOf(type, p); o.set({ visible: on, evented: on, selectable: on }); }
    c.requestRenderAll();
  }, [type]);
  /** Black on a white shirt becomes white when the shirt turns black, unless the colour was picked by hand. */
  const reink = useCallback(() => {
    for (const o of objects()) if (o.art.auto) o.set(o.art.line ? { stroke: inkRef.current } : { fill: inkRef.current });
    canvas.current?.requestRenderAll(); readPicked();
  }, [readPicked]);
  useEffect(() => { inkRef.current = ink; reink(); }, [ink, reink]);
  const setPlace = useCallback((p: PrintLocation) => {
    placeRef.current = p; setPlaceState(p); canvas.current?.discardActiveObject(); setPicked(null); showSide(p);
  }, [showSide]);

  useEffect(() => {
    const el = holder.current; if (!el) return;
    let gone = false, watch: ResizeObserver | null = null, made: Canvas | null = null;
    void (async () => {
      const { Canvas: FabricCanvas, InteractiveFabricObject, Point } = await import("fabric");
      if (gone) return;
      // corners a finger can take hold of
      Object.assign(InteractiveFabricObject.ownDefaults, { cornerSize: 13, touchCornerSize: 40, transparentCorners: false, cornerStyle: "circle", cornerColor: "#ffffff", cornerStrokeColor: "#cc0000", borderColor: "#cc0000", borderScaleFactor: 1.5, padding: 4 });
      const node = document.createElement("canvas"); el.replaceChildren(node);
      // a finger on an empty spot scrolls the page; a finger on the picked object moves it
      const c = made = new FabricCanvas(node, { selection: false, preserveObjectStacking: true, allowTouchScrolling: true });
      canvas.current = c;
      const fit = () => { const w = el.clientWidth; if (w > 0) { c.setDimensions({ width: w, height: w }); c.setZoom(w / CANVAS); c.requestRenderAll(); } };
      watch = new ResizeObserver(fit); watch.observe(el); fit();
      const drop = ({ deselected }: { deselected?: FabricObject[] }) => { const none = quiet.current ? [] : (deselected ?? []).filter((o) => noWords(o as Art)); if (none.length) { c.remove(...none); changed(); } };
      c.on("selection:created", readPicked); c.on("selection:updated", (e) => { drop(e); readPicked(); }); c.on("selection:cleared", (e) => { drop(e); setPicked(null); });
      c.on("object:modified", () => changed()); c.on("text:changed", () => { readPicked(); changed(); });
      // the middle of an object never leaves its print box
      c.on("object:moving", ({ target }) => {
        const o = target as Art; if (!o.art) return;
        const b = boxOf(o.art.place), mid = new Point(b.x + b.w / 2, b.y + b.h / 2), a = ((b.turn ?? 0) * Math.PI) / 180, at = o.getCenterPoint().subtract(mid);
        const x = Math.max(-b.w / 2, Math.min(b.w / 2, at.x * Math.cos(a) + at.y * Math.sin(a))), y = Math.max(-b.h / 2, Math.min(b.h / 2, -at.x * Math.sin(a) + at.y * Math.cos(a)));
        o.setPositionByOrigin(new Point(mid.x + x * Math.cos(a) - y * Math.sin(a), mid.y + x * Math.sin(a) + y * Math.cos(a)), "center", "center");
      });
      changed(); setReady(true);
    })();
    return () => { gone = true; watch?.disconnect(); canvas.current = null; void made?.dispose(); };
  }, [boxOf, changed, readPicked]);

  /** Puts an object in the print box in view, no larger than `share` of it, cut off where the print ends. */
  const put = useCallback(async (o: FabricObject, info: Omit<ArtInfo, "place">, share: number, most = Infinity) => {
    const c = canvas.current; if (!c) return;
    const { Rect } = await import("fabric");
    const b = boxOf(placeRef.current), x = b.x + b.w / 2, middle = b.y + b.h / 2, scale = Math.min((b.w * share) / (o.width || 1), (b.h * share) / (o.height || 1), most);
    // on a tall print a small design starts high on the chest or the back, where people wear it
    const y = b.h > 150 && !b.turn ? b.y + Math.max(b.h * 0.3, (o.height * scale) / 2 + b.h * 0.04) : middle;
    o.set({ ...MIDDLE, left: x, top: y, angle: b.turn ?? 0, scaleX: scale, scaleY: scale, clipPath: new Rect({ ...MIDDLE, left: x, top: middle, width: b.w, height: b.h, angle: b.turn ?? 0, strokeWidth: 0, absolutePositioned: true }) });
    (o as Art).art = { ...info, place: placeRef.current };
    c.add(o); c.setActiveObject(o); c.requestRenderAll(); readPicked(); changed();
  }, [boxOf, changed, readPicked]);

  const addText = useCallback(async (text: string, font: string, colour: string | null) => {
    const { IText } = await import("fabric");
    await document.fonts.load(`36px ${fontStack(font)}`).catch(() => []);
    await put(new IText(text, { fontSize: 36, fontFamily: fontStack(font), fontWeight: "bold", fill: colour ?? inkRef.current, textAlign: "center" }), { kind: "text", auto: !colour }, 0.9, 1);
  }, [put]);
  const addClip = useCallback(async (clip: Clip, picked: string | null) => {
    const colour = picked ?? inkRef.current;
    const { Path } = await import("fabric");
    await put(new Path(clip.path, (clip.line ? { fill: "", stroke: colour, strokeWidth: 2, strokeLineCap: "round", strokeLineJoin: "round" } : { fill: colour, strokeWidth: 0 }) as Partial<PathProps>), { kind: "clip", auto: !picked, ...(clip.line ? { line: true } : {}) }, 0.6);
  }, [put]);
  /** An uploaded file: its picture when a browser can draw it, else a card with its name. Either way the original is what is kept. */
  const addUpload = useCallback(async (file: File, url: string) => {
    const { FabricImage } = await import("fabric");
    const drawable = /\.(png|jpg)$/.test(url) ? url : /\.svg$/i.test(file.name) ? svgUrl(await file.text()) : null;
    const image = drawable ? await FabricImage.fromURL(drawable).catch(() => null) : null, shown = image && image.width > 0 && image.height > 0 ? image : null;
    await put(shown ?? (await FabricImage.fromURL(fileCard(file.name))), { kind: shown ? "image" : "file", url, name: file.name }, 0.8);
  }, [put]);

  const active = () => canvas.current?.getActiveObject() as Art | undefined;
  const update = useCallback(async (p: { text?: string; font?: string; colour?: string }) => {
    const o = active(); if (!o?.art) return;
    if (p.font) await document.fonts.load(`36px ${fontStack(p.font)}`).catch(() => []);
    o.set({ ...(p.text === undefined ? {} : { text: p.text }), ...(p.font ? { fontFamily: fontStack(p.font) } : {}), ...(p.colour ? (o.art.line ? { stroke: p.colour } : { fill: p.colour }) : {}) });
    if (p.colour) o.art = { ...o.art, auto: false };
    o.setCoords(); canvas.current?.requestRenderAll(); readPicked(); changed();
  }, [changed, readPicked]);
  const remove = useCallback((url?: string) => {
    const c = canvas.current, gone = url ? objects().filter((o) => o.art.url === url) : [active()].filter((o): o is Art => !!o);
    if (!c || !gone.length) return;
    c.remove(...gone); c.discardActiveObject(); c.requestRenderAll(); setPicked(null); changed();
  }, [changed]);
  const centre = useCallback(() => {
    const o = active(); if (!o?.art) return; const b = boxOf(o.art.place);
    o.set({ left: b.x + b.w / 2, top: b.y + b.h / 2 }); o.setCoords(); canvas.current?.requestRenderAll(); changed();
  }, [boxOf, changed]);
  const layer = useCallback((to: "front" | "back") => {
    const o = active(), c = canvas.current; if (!o || !c) return;
    if (to === "front") c.bringObjectToFront(o); else c.sendObjectToBack(o);
    c.requestRenderAll(); changed();
  }, [changed]);
  const undo = useCallback(async () => {
    const c = canvas.current; if (!c || quiet.current || history.current.length < 2) return;
    quiet.current = true;
    history.current = history.current.slice(0, -1);
    try { await c.loadFromJSON(history.current.at(-1)!); } finally { quiet.current = false; }
    reink(); setPicked(null); showSide(placeRef.current); changed(false);
  }, [changed, reink, showSide]);

  // Delete, Backspace and Ctrl or Command Z work like in any drawing program, never while someone types
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null, typing = !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      if (typing) return;
      if ((e.key === "Delete" || e.key === "Backspace") && active()) { e.preventDefault(); remove(); }
      else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); void undo(); }
    };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, [remove, undo]);

  /** What the order keeps: for every side with artwork its original files, a print picture of the text and clipart on it, and one preview of the garment with the art. */
  const save = useCallback(async (places: PrintLocation[], colour: string): Promise<CartSide[]> => {
    const c = canvas.current; if (!c) throw new Error("The designer is still loading.");
    c.discardActiveObject(); setPicked(null);
    const picture = (show: (o: Art) => boolean, px: number, crop: PrintBox): HTMLCanvasElement => {
      const all = objects(), was = all.map((o) => o.visible), zoom = c.getZoom(), a = ((crop.turn ?? 0) * Math.PI) / 180;
      const w = crop.w * Math.abs(Math.cos(a)) + crop.h * Math.abs(Math.sin(a)), h = crop.w * Math.abs(Math.sin(a)) + crop.h * Math.abs(Math.cos(a)), up = px / Math.max(crop.w, crop.h);
      all.forEach((o) => o.set({ visible: show(o) }));
      const raw = c.toCanvasElement(up / zoom, { left: (crop.x + crop.w / 2 - w / 2) * zoom, top: (crop.y + crop.h / 2 - h / 2) * zoom, width: w * zoom, height: h * zoom });
      all.forEach((o, i) => o.set({ visible: was[i] }));
      const out = document.createElement("canvas"), g = (out.width = Math.round(crop.w * up), out.height = Math.round(crop.h * up), out.getContext("2d")!);
      g.translate(out.width / 2, out.height / 2); g.rotate(-a); g.drawImage(raw, -raw.width / 2, -raw.height / 2);   // a sleeve print is saved upright
      return out;
    };
    const renders = new Map<string, Promise<string>>();
    const preview = (p: PrintLocation) => {
      const side = sideOf(type, p), hit = renders.get(side); if (hit) return hit;
      const top = picture((o) => sideOf(type, o.art.place) === side, PREVIEW_PX, { x: 0, y: 0, w: CANVAS, h: CANVAS });
      const made = (async () => {
        const cloth = await loadPicture(svgUrl(garmentSvg(type, side, colour, PREVIEW_PX)));
        const out = document.createElement("canvas"); out.width = out.height = PREVIEW_PX; const g = out.getContext("2d")!;
        g.fillStyle = "#f5f5f5"; g.fillRect(0, 0, PREVIEW_PX, PREVIEW_PX); g.drawImage(cloth, 0, 0, PREVIEW_PX, PREVIEW_PX); g.drawImage(top, 0, 0);
        return send(await toBlob(out), "render.png", "render");
      })();
      renders.set(side, made); return made;
    };
    const out = places.map(async (location): Promise<CartSide> => {
      const mine = objects().filter((o) => o.art.place === location), drawn = mine.some((o) => o.art.kind === "text" || o.art.kind === "clip");
      const sheet = drawn ? picture((o) => o.art.place === location, PRINT_PX, boxOf(location)) : null;
      const [render, print] = await Promise.all([preview(location), sheet ? toBlob(sheet).then((b) => send(b, "print.png", "design")) : null]);
      return { location, files: [...new Set([...mine.flatMap((o) => (o.art.url ? [o.art.url] : [])), ...(print ? [print] : [])])], render };
    });
    c.requestRenderAll();
    return Promise.all(out);
  }, [boxOf, type]);

  return [holder, { ready, place, setPlace, art, picked, canUndo, addText, addClip, addUpload, update, remove, centre, layer, undo, save }] as const;
}
export type Designer = ReturnType<typeof useDesigner>[1];
