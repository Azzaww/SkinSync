"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";

type Message = {
  id: string;
  role: "user" | "assistant";
  text: string;
  time: string;
};

const QUICK_PROMPTS = [
  "Urutan skincareku hari ini?",
  "Boleh campur retinol & AHA/BHA?",
  "Tips pemakaian sunscreen",
  "Kulitku terasa iritasi",
];

const APP_ROUTES = ["/jadwal", "/kuis", "/profil", "/analisis"];

function nowTime() {
  return new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderBoldText(line: string, keyPrefix: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={`${keyPrefix}-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <em key={`${keyPrefix}-${idx}`}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <strong key={`${keyPrefix}-${idx}`}>{part.slice(1, -1)}</strong>;
    }
    return <span key={`${keyPrefix}-${idx}`}>{part}</span>;
  });
}

export default function SkinChat() {
  const path = usePathname();
  const isAppRoute = APP_ROUTES.includes(path);

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"ai" | "assistant">("assistant");
  const [messages, setMessages] = useState<Message[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 140);
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, busy, open]);

  if (!isAppRoute) return null;

  async function sendMessage(textRaw: string) {
    const text = textRaw.trim();
    if (!text || busy) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
      time: nowTime(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          history: nextHistory.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Gagal menghubungi asisten.");
      }
      if (data.mode === "ai" || data.mode === "assistant") {
        setMode(data.mode);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: String(data.reply ?? "Maaf, coba ulangi pertanyaanmu."),
          time: nowTime(),
        },
      ]);
    } catch (err) {
      const errText =
        err instanceof Error ? err.message : "Koneksi bermasalah. Coba lagi.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: `Maaf, ${errText}`,
          time: nowTime(),
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    sendMessage(input);
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          className="chat-fab"
          onClick={() => setOpen(true)}
          aria-label="Buka SkinSync AI"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
            <path d="M19 16.5l.6 1.7 1.4.5-1.4.5-.6 1.7-.6-1.7-1.4-.5 1.4-.5.6-1.7z" />
          </svg>
          <span>Tanya AI</span>
        </button>
      )}

      {open && (
        <aside className="chat-panel" role="dialog" aria-label="SkinSync AI Assistant">
          <div className="chat-head">
            <div className="chat-head-left">
              <span className="chat-avatar" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" />
                </svg>
              </span>
              <div>
                <strong>SkinSync AI</strong>
                <span className="chat-status">
                  <span className="chat-status-dot" aria-hidden="true" />
                  {mode === "ai" ? "AI Terhubung" : "Asisten Pintar"}
                </span>
              </div>
            </div>
            <div className="chat-head-actions">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="chat-icon-btn"
                  onClick={() => setMessages([])}
                  aria-label="Hapus percakapan"
                  title="Mulai ulang chat"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="chat-icon-btn"
                onClick={() => setOpen(false)}
                aria-label="Tutup SkinSync AI"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          </div>

          <div className="chat-body" ref={listRef}>
            <div className="chat-msg assistant">
              <div className="chat-bubble">
                Halo! Aku <strong>SkinSync AI</strong>. Tanyakan seputar urutan
                skincare, kombinasi bahan aktif, atau jadwal rutin sesuai profil
                kulitmu.
              </div>
            </div>

            {messages.length === 0 && (
              <div className="chat-suggestions" aria-label="Pertanyaan cepat">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="chat-chip"
                    onClick={() => sendMessage(q)}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`chat-msg ${m.role}`}>
                <div className="chat-bubble">
                  {m.text.split("\n").map((line, i, arr) => (
                    <span key={`${m.id}-${i}`}>
                      {renderBoldText(line, `${m.id}-${i}`)}
                      {i < arr.length - 1 && <br />}
                    </span>
                  ))}
                </div>
                <span className="chat-time">{m.time}</span>
              </div>
            ))}

            {busy && (
              <div className="chat-msg assistant" aria-live="polite">
                <div className="chat-bubble typing" aria-label="Mengetik jawaban">
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            )}
          </div>

          <form className="chat-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              type="text"
              className="chat-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tulis pertanyaan skincare..."
              maxLength={800}
              disabled={busy}
            />
            <button
              type="submit"
              className="chat-send"
              disabled={busy || !input.trim()}
              aria-label="Kirim pesan"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M22 2L11 13" />
                <path d="M22 2l-7 20-4-9-9-4 20-7z" />
              </svg>
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
