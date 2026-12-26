"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Canvas, FabricImage, FabricObject, PathProps } from "fabric";
import { CANVAS, garmentSvg, holdIn, printBox, sideOf, type PrintBox } from "@/lib/garments";
import { fontStack, type Clip } from "@/lib/editor/assets";
import type { CartSide } from "@/lib/cart/cartStore";
import { hasLightBox, type Box, type Edit } from "@/lib/artwork-pixels";
import { sideList } from "@/lib/editor/sides";
import type { PrintLocation } from "@/types/database";
import { loadPicture, makePicture, readPicture, REFUSED, toBlob, type Source } from "./picture";
import "./fonts/fonts.css";

// The artwork layer of the designer. The garment is drawn by GarmentPicture under a clear Fabric canvas; the canvas holds only
// what the customer put on it. Every object knows the place it is printed on and stays on that place: another side hides it,
// never removes it. All positions are the middle of an object, in the 500 units of the garment drawing, and say so (originX and
// originY), so the default of the library can change without moving anyone's design.
export interface ArtInfo { place: PrintLocation; kind: "image" | "file" | "text" | "clip"; url?: string; name?: string; line?: boolean; /** Painted in the ink that shows on the garment, until someone picks a colour. */ auto?: boolean; /** A white box around the picture. */ lightBox?: boolean; /** What the picture tools did. `url` stays the file as it was sent. */ edit?: Edit; /** The part of that file that shows, in its own pixels. */ crop?: Box }
type Art = FabricObject & { art: ArtInfo };
/** `picture` is what the browser draws: the address of an SVG or a photo on this page, not the stored file. */
export type OnCanvas = ArtInfo & { picture?: string };
export interface Picked { place: PrintLocation; kind: ArtInfo["kind"]; text?: string; font?: string; colour?: string; url?: string; /** A picture whose pixels can be changed. */ editable?: boolean; lightBox?: boolean; edit?: Edit }

const MIDDLE = { originX: "center", originY: "center" } as const;
const KEEP = ["art"];
const HISTORY = 40, PREVIEW_PX = 1000, PRINT_PX = 2400;
const RASTER = /\.(png|jpg)$/;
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
  // a refusal is final, a lost connection or a busy server is tried again when the design goes in the cart
  if (!r.ok || !j.url) throw Object.assign(new Error(j.message ?? "The picture of your design could not be saved."), { refused: r.status >= 400 && r.status < 500 && r.status !== 429 });
  return j.url;
}

/** A text whose words were all deleted: it prints nothing, so its side is not priced, and it goes when it is let go. */
const noWords = (o: Art & { text?: string }) => o.art?.kind === "text" && !o.text?.trim();

export function useDesigner(type: string, first: PrintLocation, ink: string) {
  const holder = useRef<HTMLDivElement>(null), canvas = useRef<Canvas | null>(null);
  const history = useRef<string[]>([]), quiet = useRef(false), placeRef = useRef(first), inkRef = useRef(ink);
  const [place, setPlaceState] = useState<PrintLocation>(first);
  const [art, setArt] = useState<OnCanvas[]>([]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [over, setOver] = useState<PrintLocation[]>([]);   // places with a design larger than its print
  const [canUndo, setCanUndo] = useState(false), [ready, setReady] = useState(false);

  // edited pictures live on this page until the design goes in the cart; only then are they sent
  const made = useRef(new Map<string, { blob: Blob; sent?: Promise<string> }>()), source = useRef<Source | null>(null), runs = useRef(0), wanted = useRef<{ of: Art; edit: Edit } | null>(null), busy = useRef<Promise<void>>(Promise.resolve());
  const [working, setWorking] = useState(false), [refused, setRefused] = useState<{ url: string; text: string } | null>(null);
  useEffect(() => { const kept = made.current; return () => { for (const u of kept.keys()) URL.revokeObjectURL(u); kept.clear(); }; }, []);

  const objects = () => (canvas.current?.getObjects() ?? []) as Art[];
  const boxOf = useCallback((p: PrintLocation): PrintBox => printBox(type, p) ?? { x: 150, y: 150, w: 200, h: 200 }, [type]);

  const readPicked = useCallback(() => {
    const o = canvas.current?.getActiveObject() as (Art & { text?: string; fontFamily?: string }) | undefined;
    if (!o?.art) { setPicked(null); return; }
    placeRef.current = o.art.place; setPlaceState(o.art.place);
    setPicked({ place: o.art.place, kind: o.art.kind, text: o.text, font: o.fontFamily?.split(",")[0], colour: String((o.art.line ? o.stroke : o.fill) ?? ""),
      url: o.art.url, editable: o.art.kind === "image" && RASTER.test(o.art.url ?? ""), lightBox: o.art.lightBox, edit: o.art.edit });
  }, []);
  /** A design that fits its print stands whole inside it; true for one that is larger, of which a part will not be printed. */
  const hold = useCallback((o: Art): boolean => {
    const at = o.getCenterPoint(), k = holdIn(boxOf(o.art.place), { x: at.x, y: at.y, w: o.getScaledWidth(), h: o.getScaledHeight(), rot: o.angle });
    if (Math.abs(k.x - at.x) > 0.01 || Math.abs(k.y - at.y) > 0.01) { o.set({ left: o.left + k.x - at.x, top: o.top + k.y - at.y }); o.setCoords(); canvas.current?.requestRenderAll(); }
    return k.over;
  }, [boxOf]);
  /** After every change: what is on which side, and one step of undo. */
  const changed = useCallback((keep = true) => {
    const c = canvas.current; if (!c || quiet.current) return;
    setOver([...new Set(objects().filter((o) => !noWords(o) && hold(o)).map((o) => o.art.place))]);
    setArt(objects().filter((o) => !noWords(o)).map((o) => (o.art.kind === "image" ? { ...o.art, picture: (o as unknown as FabricImage).getSrc() } : o.art)));
    if (keep) { const now = JSON.stringify(c.toObject(KEEP)); if (now !== history.current.at(-1)) history.current = [...history.current, now].slice(-HISTORY); }
    setCanUndo(history.current.length > 1);
  }, [hold]);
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
      const { Canvas: FabricCanvas, InteractiveFabricObject } = await import("fabric");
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
      c.on("object:moving", ({ target }) => { if ((target as Art).art) hold(target as Art); });
      changed(); setReady(true);
    })();
    return () => { gone = true; watch?.disconnect(); canvas.current = null; void made?.dispose(); };
  }, [changed, hold, readPicked]);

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
  // files on their way: the address on this page stands for the stored one until it is there
  const going = useRef(new Map<string, { file: File; sent: Promise<void> | null }>());
  useEffect(() => { const kept = going.current; return () => { for (const u of kept.keys()) URL.revokeObjectURL(u.replace(/#.*$/, "")); }; }, []);
  const upload = useCallback((local: string): Promise<void> => {
    const g = going.current.get(local); if (!g) return Promise.resolve();
    return (g.sent ??= send(g.file, g.file.name, "design").then((url) => {
      going.current.delete(local);
      for (const o of objects()) if (o.art.url === local) o.art = { ...o.art, url };
      history.current = history.current.map((h) => h.replaceAll(local, url));   // also when it was undone or removed meanwhile
      if (source.current?.src === local) source.current = { ...source.current, src: url };
      setRefused((r) => (r?.url === local ? { ...r, url } : r));
      readPicked(); changed(false);
    }).catch((e: unknown) => {
      g.sent = null;
      if (!(e as { refused?: boolean }).refused) throw e;
      going.current.delete(local);
      const c = canvas.current, gone = objects().filter((o) => o.art.url === local);
      if (c && gone.length) { c.remove(...gone); c.discardActiveObject(); c.requestRenderAll(); setPicked(null); }
      history.current = history.current.filter((h) => !h.includes(local)); changed();
      throw e;
    }));
  }, [changed, readPicked]);
  /** A picked file stands on the garment at once and is sent in the background: its picture when a browser can draw it, else a card with
   *  its name. Either way the original is what is kept. The answer settles when it is stored or refused. */
  const addUpload = useCallback(async (file: File): Promise<{ sent: Promise<void> }> => {
    const ext = file.type === "image/png" ? "png" : file.type === "image/jpeg" ? "jpg" : null;
    // the ending says what it is, as in a stored address; a browser leaves out what follows #
    const url = `${URL.createObjectURL(file)}#file.${ext ?? "other"}`;
    going.current.set(url, { file, sent: null });
    const { FabricImage } = await import("fabric");
    const drawable = RASTER.test(url) ? url : /\.svg$/i.test(file.name) ? svgUrl(await file.text()) : null;
    const image = drawable ? await FabricImage.fromURL(drawable).catch(() => null) : null, shown = image && image.width > 0 && image.height > 0 ? image : null;
    const lightBox = !!shown && drawable === url && (await readPicture(url, 400).then((p) => hasLightBox(p.pixels)).catch(() => false));
    await put(shown ?? (await FabricImage.fromURL(fileCard(file.name))), { kind: shown ? "image" : "file", url, name: file.name, ...(lightBox ? { lightBox } : {}) }, 0.8);
    return { sent: upload(url) };
  }, [put, upload]);

  const active = () => canvas.current?.getActiveObject() as Art | undefined;
  /** The picked picture with these changes, worked out from the original; none gives the original back. What is left keeps its place and size on the garment.
   *  A change starts from the last one asked for, also while that one is still being made, so quick taps add up. */
  const editPicture = useCallback((change: (was: Edit) => Edit, wait = 0): Promise<void> => {
    const o = active() as (Art & FabricImage) | undefined, url = o?.art.url; if (!o || !url) return Promise.resolve();
    const next = change(wanted.current?.of === o ? wanted.current.edit : o.art.edit ?? {}); wanted.current = { of: o, edit: next };
    const run = ++runs.current, stale = () => runs.current !== run || !objects().includes(o), asked = !!(next.clear || next.trim || next.ink);
    const work = async () => {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      if (stale()) return;
      setWorking(true); setRefused(null);
      let src = url, crop: Box | undefined;
      if (asked) {
        if (source.current?.src !== url) source.current = await readPicture(url);
        const m = await makePicture(source.current, next, stale); if (!m || stale()) return;
        const why = !m.ok ? m.why : next.trim && !o.art.edit?.trim && m.full ? "full" : null;
        if (!m.ok || why) { setRefused({ url, text: REFUSED[why ?? "unread"] }); return; }
        crop = m.crop; src = URL.createObjectURL(m.blob); made.current.set(src, { blob: m.blob });
      }
      const image = await loadPicture(src); if (stale()) return;
      const was = o.art.crop ?? { x: 0, y: 0, w: o.width, h: o.height }, size = { x: (o.scaleX * o.width) / was.w, y: (o.scaleY * o.height) / was.h }, a = (o.angle * Math.PI) / 180;
      o.setElement(image);
      const now = crop ?? { x: 0, y: 0, w: o.width, h: o.height };
      const x = (now.x + now.w / 2 - was.x - was.w / 2) * size.x * (o.flipX ? -1 : 1), y = (now.y + now.h / 2 - was.y - was.h / 2) * size.y * (o.flipY ? -1 : 1);
      o.set({ scaleX: (size.x * now.w) / o.width, scaleY: (size.y * now.h) / o.height, left: o.left + x * Math.cos(a) - y * Math.sin(a), top: o.top + x * Math.sin(a) + y * Math.cos(a) });
      o.art = { ...o.art, edit: asked ? next : undefined, crop };
      o.setCoords(); canvas.current?.requestRenderAll(); readPicked(); changed();
      // a picture no step of undo needs any more frees its memory
      for (const u of made.current.keys()) if (u !== src && !history.current.some((h) => h.includes(u))) { URL.revokeObjectURL(u); made.current.delete(u); }
    };
    return (busy.current = work().catch(() => setRefused({ url, text: REFUSED.unread })).finally(() => { if (runs.current === run) { wanted.current = null; setWorking(false); } }));
  }, [changed, readPicked]);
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
    await busy.current;
    // what is still on its way arrives first; one that was lost is sent again
    await Promise.all([...going.current.keys()].filter((u) => objects().some((o) => o.art.url === u)).map(upload));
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
    /** An edited picture is sent once, by the same way in as every file. */
    const sent = (o: Art): Promise<string> => {
      const m = made.current.get((o as unknown as FabricImage).getSrc()); if (!m) return Promise.reject(new Error("Your picture could not be saved. Press Use the original and try again."));
      return (m.sent ??= send(m.blob, "picture.png", "render").catch((e: unknown) => { m.sent = undefined; throw e; }));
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
      const edited = mine.filter((o) => o.art.edit), asSent = (from: Art[]) => from.flatMap((o) => (o.art.url ? [o.art.url] : []));
      const [render, print, ...pictures] = await Promise.all([preview(location), sheet ? toBlob(sheet).then((b) => send(b, "print.png", "design")) : null, ...edited.map(sent)]);
      return { location, files: sideList([...asSent(mine.filter((o) => !o.art.edit)), ...(print ? [print] : [])], pictures as string[], asSent(edited)), render };
    });
    c.requestRenderAll();
    return Promise.all(out);
  }, [boxOf, type, upload]);

  return [holder, { ready, place, setPlace, art, over, picked, canUndo, addText, addClip, addUpload, editPicture, working, refused, update, remove, centre, layer, undo, save }] as const;
}
export type Designer = ReturnType<typeof useDesigner>[1];
