"use client";

/** Prints the page a person is on. What is not the paper itself carries print:hidden. */
export const PrintButton = ({ label = "Print" }: { label?: string }) => <button type="button" data-bm="sm" onClick={() => window.print()} className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">{label}</button>;
