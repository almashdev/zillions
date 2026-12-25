"use client";

import dynamic from "next/dynamic";
import type { Product, ProductPrintArea } from "@/types/database";
import type { DesignLink } from "./CanvasEditor";

// The canvas editor (Fabric.js) is heavy and browser-only: it loads after the page, never on the server.
const CanvasEditor = dynamic(() => import("./CanvasEditor").then((m) => m.CanvasEditor), {
  ssr: false,
  // the same frame as the designer, so nothing under it moves when it arrives
  loading: () => (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 min-h-[150vh]">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 xl:gap-16">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="h-11" />
          <div className="mx-auto grid aspect-square w-full max-w-[640px] place-items-center border border-brand-grey-dark bg-gradient-to-b from-white to-brand-grey"><p role="status" className="font-subheading uppercase tracking-widest text-brand-black/60">Loading the designer</p></div>
        </div>
        <div className="hidden h-96 bg-brand-grey lg:block" />
      </div>
    </div>
  ),
});

export function EditorLoader(props: { product: Product; printAreas: ProductPrintArea[]; start?: DesignLink }) {
  return <CanvasEditor {...props} tenantPricing={null} />;
}
