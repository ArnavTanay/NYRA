"use client";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabaseClient";

type Msg = { role: "user" | "assistant"; content: string; time: string; emotion?: string; memories?: string[] };
const MOODS: Record<string, string> = { joy: "#ffd166", sadness: "#8ab6ff", fear: "#c3a6ff", anger: "#ff8f87", loneliness: "#7fd8c8", numbness: "#c3c5d6" };
const TABS = [["home", "◉", "Home"], ["chat", "✎", "Chat"], ["memories", "❖", "Memories"], ["settings", "⚙", "Settings"]];
const api = async (path: string, init: RequestInit = {}) => {
  const { data: { session } } = await supabase.auth.getSession();
  return fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
};
const STARTERS = ["I had a rough day", "What do you remember about me?", "Help me plan tomorrow"];
const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("home");
  const [uid, setUid] = useState("");
  const [theme, setTheme] = useState("system");
  const [memories, setMemories] = useState<{ id: string; content: string }[] | null>(null);
  const [note, setNote] = useState("");
  const [query, setQuery] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return;
      setUid(user.id);
      setName(user.user_metadata?.full_name || user.email?.split("@")[0] || "");
      try {
        setTheme(localStorage.getItem("theme") || "system");
        setMessages(JSON.parse(localStorage.getItem(`chat:${user.id}`) || "[]"));
      } catch {}
    });
  }, []);
  useEffect(() => {
    if (uid) try { localStorage.setItem(`chat:${uid}`, JSON.stringify(messages.slice(-60))); } catch {}
  }, [messages, uid]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy, tab]);

  const ask = async (history: Msg[]) => {
    setBusy(true);
    setError("");
    try {
      const res = await api("/chat", { method: "POST", body: JSON.stringify({ messages: history.slice(-20).map(({ role, content }) => ({ role, content })) }) });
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
    setTab("chat");
    const history: Msg[] = [...messages, { role: "user", content: text.trim(), time: now() }];
    setMessages(history);
    setInput("");
    ask(history);
  };

  const loadMemories = async () => {
    setNote("");
    try {
      const res = await api("/memories");
      if (!res.ok) throw new Error();
      setMemories(await res.json());
    } catch { setNote("Couldn't load memories. Open this tab again to retry."); }
  };
  const open = (t: string) => { setTab(t); if (t === "memories" || t === "home") loadMemories(); };
  useEffect(() => { if (uid) loadMemories(); }, [uid]);

  const forget = async (id: string) => {
    if (!window.confirm(id === "all" ? "Delete every memory? This can't be undone." : "Delete this memory?")) return;
    const res = await api(`/memories/${id}`, { method: "DELETE" });
    if (res.ok) loadMemories(); else setNote("Couldn't delete. Try again.");
  };

  const pickTheme = (t: string) => {
    setTheme(t);
    document.documentElement.dataset.theme = t === "system" ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : t;
    try { if (t === "system") localStorage.removeItem("theme"); else localStorage.setItem("theme", t); } catch {}
  };

  const saveName = async () => {
    const { error } = await supabase.auth.updateUser({ data: { full_name: name } });
    setNote(error ? "Couldn't save your name." : "Name saved.");
  };

  const logout = async () => {
    try { localStorage.removeItem(`chat:${uid}`); } catch {}
    await supabase.auth.signOut();
    window.location.href = "/login";
  };

  const moods = messages.filter((m) => m.emotion).slice(-16).map((m) => m.emotion!);
  const mood = moods[moods.length - 1];

  return (
    <div className="shell">
      <nav>
        <div className="brand">NYRA</div>
        {TABS.map(([id, icon, label]) => (
          <button key={id} className={tab === id ? "on" : ""} onClick={() => open(id)}><span aria-hidden>{icon}</span>{label}</button>
        ))}
      </nav>

      {tab === "home" && (
        <section><div className="wrap">
          <h1>Hi{name && `, ${name}`}. How are you, really?</h1>
          <div className="grid">
            <div className="card">
              <h2>Your mood ring</h2>
              <div className="ring">
                <div className="orb" style={{ background: MOODS[mood] || "#d9dbea" }}>{mood || "no read yet"}</div>
                {moods.map((m, i) => {
                  const angle = (i / 16) * 2 * Math.PI - Math.PI / 2;
                  return <span key={i} className="dot" title={m} style={{ left: 110 + 96 * Math.cos(angle), top: 110 + 96 * Math.sin(angle), background: MOODS[m] || "#c3c5d6" }} />;
                })}
              </div>
              <p className="muted">Each dot is a recent message, coloured by the emotion NYRA detected.</p>
            </div>
            <div className="stack">
              <div className="card"><div className="big">{memories ? memories.length : "–"}</div><p className="muted">things NYRA remembers</p></div>
              <div className="card stack">
                <h2>Start talking</h2>
                {STARTERS.map((s) => <button key={s} className="btn" disabled={busy} onClick={() => send(s)}>{s}</button>)}
              </div>
            </div>
          </div>
        </div></section>
      )}

      {tab === "chat" && (
        <main className="chat">
          <div className="feed">
            <div className="row"><button className="btn" disabled={busy} onClick={() => { setMessages([]); setError(""); }}>New chat</button></div>
            {messages.length === 0 && <p className="muted">Say anything. NYRA is listening.</p>}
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
            {error && <p role="alert">{error} <button className="btn" onClick={() => ask(messages)}>Retry</button></p>}
            <div ref={end} />
          </div>
          <div className="bar">
            <textarea className="field" rows={1} value={input} aria-label="Message" placeholder="Talk to NYRA"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button className="btn primary" disabled={busy || !input.trim()} onClick={() => send()}>Send</button>
          </div>
        </main>
      )}

      {tab === "memories" && (
        <section><div className="wrap">
          <h1>What NYRA remembers</h1>
          <input className="field" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search memories" aria-label="Search memories" />
          {note && <p role="alert">{note}</p>}
          {memories?.length === 0 && <p className="muted">Nothing yet. Start a chat and it will show up here.</p>}
          {memories?.filter((m) => m.content.toLowerCase().includes(query.toLowerCase())).map((m) => (
            <div key={m.id} className="card stack">
              <p style={{ overflowWrap: "anywhere" }}>{m.content}</p>
              <div className="row"><button className="btn" onClick={() => forget(m.id)}>Forget</button></div>
            </div>
          ))}
        </div></section>
      )}

      {tab === "settings" && (
        <section><div className="wrap">
          <h1>Settings</h1>
          <div className="card stack">
            <h2>Your name</h2>
            <input className="field" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
            <div className="row"><button className="btn primary" onClick={saveName}>Save name</button></div>
          </div>
          <div className="card stack">
            <h2>Theme</h2>
            <div className="row">{["light", "dark", "system"].map((t) => <button key={t} className={`btn ${theme === t ? "on" : ""}`} onClick={() => pickTheme(t)}>{t}</button>)}</div>
          </div>
          <div className="card stack">
            <h2>Your data</h2>
            <div className="row">
              <button className="btn" onClick={() => forget("all")}>Delete all memories</button>
              <button className="btn" onClick={logout}>Log out</button>
            </div>
          </div>
          {note && <p role="status">{note}</p>}
        </div></section>
      )}
    </div>
  );
}
