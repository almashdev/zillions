"use client";
import dynamic from "next/dynamic";

// Kit panels with a row of tabs, drawn in the browser only. The portal pages stream behind their skeleton, and the kit's motion
// runtime adds the sliding pill to every tab row it finds: on a slow computer that happened before React had taken over the
// streamed HTML, and React threw the page away (error 418). The panels read their rows in the browser anyway.
const Wait = () => <p role="status" className="font-body p-6">Loading.</p>;
export const LensPanel = dynamic(() => import("@almash/kit/lens").then((m) => m.LensPanel), { ssr: false, loading: Wait });
export const InboxPanel = dynamic(() => import("@almash/kit/inbox/Inbox").then((m) => m.Inbox), { ssr: false, loading: Wait });
export const HistoryPanel = dynamic(() => import("@almash/kit/inbox/History").then((m) => m.History), { ssr: false, loading: Wait });
export const ChatInbox = dynamic(() => import("@almash/kit/chat/inbox").then((m) => m.ChatInbox), { ssr: false, loading: Wait });
