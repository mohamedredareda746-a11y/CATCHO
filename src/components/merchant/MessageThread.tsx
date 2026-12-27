"use client";
import React, { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export interface Msg { id: string; senderRole: "merchant" | "customer"; senderUserId?: string; body: string; createdAt: string; }

/** Order-scoped conversation between the customer and the merchant team. */
export default function MessageThread({ orderId, initialMessages, viewer, canSend = true }: { orderId: string; initialMessages: Msg[]; viewer: "merchant" | "customer"; canSend?: boolean }) {
  const { api } = useApp();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => { boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight }); }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true); setError("");
    try {
      const d = await api(viewer === "merchant" ? "merchant:messageSend" : "customer:messageSend", { orderId, body: text.trim() });
      if (Array.isArray(d.messages)) setMessages(d.messages);
      setText("");
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  return (
    <div>
      <div ref={boxRef} className="max-h-64 space-y-2 overflow-y-auto rounded-2xl bg-cream/60 border border-line p-3">
        {messages.length === 0 && <p className="text-sm text-stone-400">Aucun message pour le moment.</p>}
        {messages.map((m) => {
          const own = m.senderRole === viewer;
          return (
            <div key={m.id} className={"flex " + (own ? "justify-end" : "justify-start")}>
              <div className={"max-w-[85%] rounded-2xl px-3 py-2 text-sm " + (own ? "bg-pine text-white rounded-br-md" : "bg-white border border-line rounded-bl-md")}>
                <p className="whitespace-pre-wrap">{m.body}</p>
                <p className={"mt-0.5 text-[10px] " + (own ? "text-white/70" : "text-stone-400")}>
                  {m.senderRole === "merchant" ? "Boutique" : "Client"} · {new Date(m.createdAt).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {canSend ? (
        <form onSubmit={send} className="mt-2 flex gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} aria-label="Votre message"
            placeholder={viewer === "merchant" ? "Écrire au client au sujet de cette commande…" : "Écrire à la boutique au sujet de cette commande…"}
            className="min-w-0 flex-1 rounded-full border border-line bg-white px-4 py-2.5 text-sm outline-none focus:border-pine" />
          <button type="submit" disabled={busy || !text.trim()} className="flex items-center gap-1.5 rounded-full bg-pine px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40">
            <Send size={15} aria-hidden /> Envoyer
          </button>
        </form>
      ) : <p className="mt-2 text-xs text-stone-400">Vous n&rsquo;avez pas la permission d&rsquo;envoyer des messages (communications.manage).</p>}
      {error && <p className="mt-1 text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
