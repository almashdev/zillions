"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fillReply, type Reply } from "./leads";

/** The saved replies inside the answer form of the inbox (the kit draws the form): choosing one fills the message, ready to change and send. */
export function InboxReplies({ replies }: { replies: Reply[] }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const look = () => {
      const form = document.querySelector("form.aki-answer");
      if (!form) { setHost(null); return; }
      let h = form.querySelector<HTMLElement>(":scope > [data-replies]");
      if (!h) { h = document.createElement("div"); h.dataset.replies = ""; form.prepend(h); }
      setHost(h);
    };
    look();
    const o = new MutationObserver(look);
    o.observe(document.querySelector("[data-inbox]") ?? document.body, { childList: true, subtree: true });
    return () => o.disconnect();
  }, []);
  if (!host || !replies.length) return null;
  const fill = (id: string) => {
    const r = replies.find((x) => x.id === id), box = host.closest("form")?.querySelector("textarea");
    if (!r || !box) return;
    const name = host.closest(".aki-thread")?.querySelector("h2")?.textContent ?? "";
    // the kit holds the text in its own state: the browser's setter and an input event reach it like typing does
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(box, fillReply(r.body, /^visitor/i.test(name) || name.includes("@") ? null : name));
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus();
  };
  return createPortal(<label>Saved reply<br /><select className="aki-field" value="" onChange={(e) => fill(e.target.value)}><option value="">Choose one to start from</option>{replies.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>, host);
}
