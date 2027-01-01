"use client";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";

type Msg = { role: "user" | "assistant"; content: string; time: string; emotion?: string; memories?: string[] };
const STARTERS = ["I had a rough day", "What do you remember about me?", "Help me plan tomorrow"];
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setName(user.user_metadata?.full_name || user.email?.split("@")[0] || "");
    });
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  const ask = async (history: Msg[]) => {
    setBusy(true);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ messages: history.map(({ role, content }) => ({ role, content })) }),
      });
      if (res.status === 401) throw new Error("Your session expired. Log out and log in again.");
      if (!res.ok) throw new Error("NYRA couldn't reply.");
      const data = await res.json();
      setMessages([...history, { role: "assistant", content: data.response, time: now(), emotion: data.emotion, memories: data.memories }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "NYRA couldn't reply.");
    } finally {
      setBusy(false);
    }
  };

  const send = (text = input) => {
    if (!text.trim() || busy) return;
    const history: Msg[] = [...messages, { role: "user", content: text.trim(), time: now() }];
    setMessages(history);
    setInput("");
    ask(history);
  };

  const toggleTheme = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  };

  const logout = async () => {
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  return (
    <main className="app">
      <header className="top">
        <strong>NYRA</strong>
        <button className="btn" disabled={busy} onClick={() => { setMessages([]); setError(""); }}>New chat</button>
        <button className="btn" onClick={toggleTheme} aria-label="Switch light or dark mode">◐</button>
        <button className="btn" onClick={logout}>Log out</button>
      </header>

      <div className="feed">
        {messages.length === 0 && (
          <div className="empty">
            <h1>Hi{name && `, ${name}`}</h1>
            <p className="muted">I remember our past chats and adjust to how you feel.</p>
            {STARTERS.map((s) => <button key={s} className="btn" onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <div className="bubble">{m.content}</div>
            <span className="muted">{m.time}</span>
            {m.emotion && (
              <details className="muted">
                <summary>Why this reply</summary>
                <p>Detected emotion: {m.emotion}</p>
                <p>Memories used: {m.memories?.length ?? 0}</p>
                {m.memories?.map((x, j) => <p key={j}>• {x}</p>)}
              </details>
            )}
          </div>
        ))}
        {busy && <p className="muted">NYRA is typing…</p>}
        {error && (
          <p role="alert">{error} <button className="btn" onClick={() => ask(messages)}>Retry</button></p>
        )}
        <div ref={end} />
      </div>

      <div className="bar">
        <textarea
          rows={1}
          value={input}
          aria-label="Message"
          placeholder="Talk to NYRA"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
        />
        <button className="send" disabled={busy || !input.trim()} onClick={() => send()}>Send</button>
      </div>
    </main>
  );
}
