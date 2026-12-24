"use client";

import dynamic from "next/dynamic";
import type { Product, ProductPrintArea } from "@/types/database";
import type { DesignLink } from "./CanvasEditor";

// The canvas editor (Fabric.js) is heavy and browser-only: it loads after the page, never on the server.
const CanvasEditor = dynamic(() => import("./CanvasEditor").then((m) => m.CanvasEditor), {
  ssr: false,
  loading: () => <div className="max-w-7xl mx-auto px-4 py-16 font-subheading uppercase tracking-widest text-brand-black/60" role="status">Loading the designer</div>,
});

export function EditorLoader(props: { product: Product; printAreas: ProductPrintArea[]; start?: DesignLink }) {
  return <CanvasEditor {...props} tenantPricing={null} />;
}
