"use client";

import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { useTenant } from "@/components/providers/TenantProvider";
import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/types/database";
import { v4 as uuid } from "uuid";

const SESSION_KEY = "zillions-chat-session";

export function ChatWidget() {
  const tenant = useTenant();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: `Hi! I'm ${tenant.name}'s virtual assistant. Ask me about pricing, products, file requirements, or get a live quote — just describe your order in plain English.`,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sessionId] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = sessionStorage.getItem(SESSION_KEY);
      if (stored) return stored;
      const newId = uuid();
      sessionStorage.setItem(SESSION_KEY, newId);
      return newId;
    }
    return uuid();
  });
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    const newMessages = [...messages, userMsg];
    setMessages(newMessages);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: newMessages, sessionId }),
      });
      const data = await res.json();

      if (data.message) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.message,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Sorry, I ran into an error. Email us at ${tenant.contact_email} and we'll help you right away.`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end gap-3">
      {/* Chat panel */}
      {open && (
        <div className="w-[360px] max-h-[520px] flex flex-col bg-white shadow-2xl border border-brand-grey-dark">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-brand-black text-white">
            <div>
              <p className="font-subheading text-sm font-semibold uppercase tracking-wide">
                {tenant.name} Support
              </p>
              <p className="font-body text-xs text-white/50">Typically replies instantly</p>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 hover:text-brand-red transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={cn(
                  "max-w-[85%] p-3 font-body text-sm leading-relaxed",
                  msg.role === "user"
                    ? "self-end bg-brand-black text-white"
                    : "self-start bg-brand-grey text-brand-black"
                )}
              >
                {msg.content}
              </div>
            ))}
            {loading && (
              <div className="self-start bg-brand-grey p-3">
                <Loader2 className="w-4 h-4 animate-spin text-brand-black/40" />
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Input */}
          <div className="flex border-t border-brand-grey-dark">
            <textarea
              className="flex-1 resize-none px-4 py-3 font-body text-sm focus:outline-none text-brand-black placeholder-brand-black/30"
              placeholder='Try "100 black hoodies, 2-color screen print front, rush"'
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
            />
            <button
              onClick={sendMessage}
              disabled={loading || !input.trim()}
              className="px-4 bg-brand-red text-white hover:bg-brand-red-dark transition-colors disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Toggle button */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-14 h-14 bg-brand-red text-white rounded-full shadow-lg hover:bg-brand-red-dark transition-colors flex items-center justify-center"
        aria-label="Open chat"
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
      </button>
    </div>
  );
}
