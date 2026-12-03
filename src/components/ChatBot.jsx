import React, { useEffect, useMemo, useRef, useState } from "react";

const SUPABASE_URL = "https://faqfgqdjhgfgnuderdtd.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhcWZncWRqaGdmZ251ZGVyZHRkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyOTg2MzIsImV4cCI6MjExMTg3NDYzMn0.fEKT4j3-Q4eE5dBkcq0nHVsOccWXEoIHj1Zx-lUI1jM";
const CHAT_FUNCTION_URL = SUPABASE_URL + "/functions/v1/salam-chat";
const CHAT_STORAGE = "salam_ai_chats";
const ACTIVE_STORAGE = "salam_ai_active";
const MEMORY_STORAGE = "salam_ai_memory";

const starters = [
  ["✳", "Think through an idea", "Help me develop an idea I've been thinking about."],
  ["⌘", "Make something clearer", "Help me understand a complicated topic in simple terms."],
  ["↗", "Plan my next move", "Help me create a practical plan for a goal."],
  ["✎", "Write with me", "Help me write something thoughtful and clear."]
];

function readStorage(key, fallback) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
}
function readStoredString(key) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}
function safeWriteStorage(key, value) {
  try { window.localStorage.setItem(key, value); return true; } catch { return false; }
}
function safeRemoveStorage(key) {
  try { window.localStorage.removeItem(key); } catch { /* storage may be unavailable */ }
}

function makeId() {
  return window.crypto?.randomUUID?.() || String(Date.now()) + Math.random().toString(16).slice(2);
}

function timeLabel() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function ChatBot() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState(() => {
    const saved = readStorage(CHAT_STORAGE, []);
    return Array.isArray(saved) ? saved.filter((chat) => chat && typeof chat === "object").map((chat) => ({
      ...chat,
      id: String(chat.id || makeId()),
      title: typeof chat.title === "string" ? chat.title : "A previous thought",
      messages: Array.isArray(chat.messages) ? chat.messages.filter((message) => message && typeof message.content === "string") : [],
      updatedAt: Number(chat.updatedAt) || 0
    })) : [];
  });
  const [activeId, setActiveId] = useState(() => readStoredString(ACTIVE_STORAGE));
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [memory, setMemory] = useState(() => {
    const saved = readStorage(MEMORY_STORAGE, []);
    return Array.isArray(saved) ? saved.filter((item) => typeof item === "string") : [];
  });
  const [memoryDraft, setMemoryDraft] = useState("");
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [listening, setListening] = useState(false);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    const saved = readStorage(CHAT_STORAGE, []);
    if (Array.isArray(saved)) setHistory(saved);
    const safeSaved = Array.isArray(saved) ? saved : [];
    const id = readStoredString(ACTIVE_STORAGE);
    const found = safeSaved.find((chat) => chat && chat.id === id);
    if (found) {
      setActiveId(id);
      setMessages(found.messages || []);
    }
  }, []);

  useEffect(() => {
    try {
      safeWriteStorage(CHAT_STORAGE, JSON.stringify(history));
      if (activeId) safeWriteStorage(ACTIVE_STORAGE, activeId);
      else safeRemoveStorage(ACTIVE_STORAGE);
    } catch {
      setNotice("This browser could not save chat history. Check its storage settings.");
    }
  }, [history, activeId]);

  useEffect(() => {
    try {
      safeWriteStorage(MEMORY_STORAGE, JSON.stringify(memory));
    } catch {
      setNotice("Memory could not be saved in this browser.");
    }
  }, [memory]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, loading]);

  useEffect(() => () => {
    recognitionRef.current?.stop?.();
    window.speechSynthesis?.cancel?.();
  }, []);

  const filteredHistory = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return history;
    return history.filter((chat) =>
      String(chat.title || "").toLowerCase().includes(query) ||
      (Array.isArray(chat.messages) ? chat.messages : []).some((message) => String(message?.content || "").toLowerCase().includes(query))
    );
  }, [history, search]);

  function saveChat(next, id, customTitle) {
    const first = next.find((message) => message.role === "user");
    const title = customTitle || (first?.content || "A new thought").slice(0, 42);
    setHistory((previous) => {
        const item = { id, title, messages: next, updatedAt: Date.now() };
      return [item, ...previous.filter((chat) => chat.id !== id)].sort((a, b) => b.updatedAt - a.updatedAt);
    });
  }

  function newChat() {
    if (loading) return;
    setMessages([]);
    setActiveId(null);
    setInput("");
    setSidebarOpen(false);
    setMemoryOpen(false);
    inputRef.current?.focus();
  }

  function openChat(chat) {
    if (loading) return;
    setActiveId(chat.id);
    setMessages(chat.messages || []);
    setSidebarOpen(false);
    setMemoryOpen(false);
  }

  function renameChat(chat) {
    const nextTitle = window.prompt("Choose a name for this conversation:", chat.title);
    if (!nextTitle?.trim()) return;
    setHistory((previous) => previous.map((item) =>
      item.id === chat.id ? { ...item, title: nextTitle.trim().slice(0, 60) } : item
    ));
  }

  function deleteChat(chat) {
    if (!window.confirm("Delete this conversation from this browser?")) return;
    setHistory((previous) => previous.filter((item) => item.id !== chat.id));
    if (activeId === chat.id) {
      setMessages([]);
      setActiveId(null);
    }
  }

  function saveMemory() {
    const entries = memoryDraft.split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 30);
    setMemory(entries);
    setMemoryDraft(entries.join("\n"));
    setNotice("Your memory has been saved on this device.");
  }

  function clearMemory() {
    if (!window.confirm("Clear all saved SALAM SALAM AI memories from this browser?")) return;
    setMemory([]);
    setMemoryDraft("");
    setNotice("Saved memory cleared from this device.");
  }

  function toggleVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setNotice("Voice typing is not supported in this browser. Try Chrome on your phone or laptop.");
      return;
    }
    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || "";
      setInput((current) => (current ? current + " " : "") + spoken);
      setListening(false);
      inputRef.current?.focus();
    };
    recognition.onerror = () => {
      setListening(false);
      setNotice("I couldn't capture that. Please check microphone permission and try again.");
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setNotice("Listening… speak your message.");
    } catch {
      setListening(false);
      setNotice("The microphone could not start. Please try again.");
    }
  }

  function speak(text) {
    if (!("speechSynthesis" in window)) {
      setNotice("Read-aloud is not supported in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 1;
    window.speechSynthesis.speak(utterance);
  }

  async function handleSend(value = input) {
    const prompt = value.trim();
    if (!prompt || loading) return;

    let nextMemory = memory;
    const rememberMatch = prompt.match(/^(?:remember(?: that)?|save this:)\s*(.+)$/i);
    if (rememberMatch?.[1]) {
      const entry = rememberMatch[1].trim();
      nextMemory = [...memory.filter((item) => item.toLowerCase() !== entry.toLowerCase()), entry].slice(-30);
      setMemory(nextMemory);
      setMemoryDraft(nextMemory.join("\n"));
      setNotice("I'll keep that in mind on this device.");
    } else if (/^(forget everything you remember|clear my memory)$/i.test(prompt)) {
      nextMemory = [];
      setMemory([]);
      setMemoryDraft("");
      setNotice("Your saved memory has been cleared from this device.");
    }

    const id = activeId || makeId();
    const next = [...messages, { role: "user", content: prompt, time: timeLabel() }];
    setActiveId(id);
    setMessages(next);
    setInput("");
    saveChat(next, id);
    setLoading(true);
    setNotice("");

    try {
      const response = await fetch(CHAT_FUNCTION_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: SUPABASE_ANON_KEY,
          Authorization: "Bearer " + SUPABASE_ANON_KEY
        },
        body: JSON.stringify({
          messages: next.slice(-40).map((message) => ({ role: message.role, content: message.content })),
          memory: nextMemory
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed (" + response.status + ")");
      const completed = [...next, {
        role: "assistant",
        content: data.text || "I couldn't form a reply just now. Try again.",
        time: timeLabel()
      }];
      setMessages(completed);
      saveChat(completed, id);
    } catch (error) {
      const failed = [...next, {
        role: "assistant",
        content: "I couldn't complete that just now. " + error.message,
        time: timeLabel()
      }];
      setMessages(failed);
      saveChat(failed, id);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="salam-shell">
      {sidebarOpen && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={"salam-sidebar " + (sidebarOpen ? "sidebar-visible" : "")}>
        <a className="salam-brand" href="#" onClick={(event) => { event.preventDefault(); newChat(); }}>
          <span className="brand-mark">S<i>S</i></span>
          <span className="brand-copy"><strong>SALAM SALAM</strong><small>YOUR THINKING SPACE</small></span>
        </a>
        <button className="new-chat" onClick={newChat}><span>＋</span> Start a fresh thought</button>
        <button className="memory-open-button" onClick={() => { setMemoryDraft(memory.join("\n")); setMemoryOpen((open) => !open); }}>
          <span>✧</span> My memory <small>{memory.length} saved</small>
        </button>
        {memoryOpen && (
          <section className="memory-panel">
            <div className="panel-heading"><strong>YOUR MEMORY</strong><button onClick={() => setMemoryOpen(false)} aria-label="Close memory">×</button></div>
            <p>Save details you want SALAM SALAM AI to remember on this device. One memory per line.</p>
            <textarea value={memoryDraft} onChange={(event) => setMemoryDraft(event.target.value)} placeholder={"I prefer simple explanations.\nI'm studying aerospace engineering."} rows={6} />
            <div className="memory-actions"><button onClick={saveMemory}>Save memory</button><button className="subtle-action" onClick={clearMemory}>Clear</button></div>
            <small>Stored only in this browser. It is not synced between devices.</small>
          </section>
        )}
        <div className="side-label">YOUR SPACE</div>
        <input className="history-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search conversations…" aria-label="Search conversations" />
        <div className="history-list">
          {filteredHistory.length ? filteredHistory.map((chat) => (
            <div className={"history-entry " + (activeId === chat.id ? "history-entry-active" : "")} key={chat.id}>
              <button className="history-item" onClick={() => openChat(chat)}>
                <span className="history-glyph">◌</span><span>{chat.title}</span>
              </button>
              <div className="history-actions">
                <button title="Rename conversation" aria-label="Rename conversation" onClick={() => renameChat(chat)}>✎</button>
                <button title="Delete conversation" aria-label="Delete conversation" onClick={() => deleteChat(chat)}>×</button>
              </div>
            </div>
          )) : <p className="history-empty">{search ? "No matching conversations." : "Your conversations will find a home here."}</p>}
        </div>
        <div className="sidebar-bottom"><span className="online-dot" /> A little space to think, create and explore.</div>
      </aside>

      <main className="salam-main">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu">☰</button>
          <div className="topbar-context"><span className="context-dot" /> PERSONAL AI SPACE</div>
          <div className="topbar-right">
            <span className="status-pill"><i /> READY TO EXPLORE</span>
            <div className="profile-orb">S</div>
          </div>
        </header>

        <section className={"conversation " + (messages.length ? "conversation-active" : "conversation-welcome")}>
          {!messages.length ? (
            <div className="welcome-panel">
              <div className="welcome-symbol"><div className="symbol-core">S</div><span className="symbol-orbit orbit-a" /><span className="symbol-orbit orbit-b" /><span className="symbol-spark">✳</span></div>
              <div className="welcome-overline">A DIFFERENT KIND OF THINKING SPACE</div>
              <h1>Good things begin<br />with <em>a thought.</em></h1>
              <p className="welcome-description">A place to untangle ideas, explore questions and turn the things on your mind into something meaningful.</p>
              <div className="prompt-grid">{starters.map((starter) => (
                <button className="prompt-card" key={starter[1]} onClick={() => handleSend(starter[2])}>
                  <span className="prompt-icon">{starter[0]}</span><span><strong>{starter[1]}</strong><small>{starter[2]}</small></span><b>↗</b>
                </button>
              ))}</div>
              <div className="welcome-footnote"><span /> YOUR SPACE. YOUR PACE. YOUR IDEAS.</div>
            </div>
          ) : (
            <div className="message-stream">
              <div className="conversation-heading"><span>YOUR CONVERSATION</span><button onClick={newChat}>＋ New thought</button></div>
              {messages.map((message, index) => (
                <article className={"message-row " + (message.role === "user" ? "from-user" : "from-salam")} key={index}>
                  {message.role === "assistant" && <div className="assistant-avatar">S<span>✳</span></div>}
                  <div className="message-content">
                    <div className="message-author">{message.role === "user" ? "YOU" : "SALAM SALAM AI"} <time>{message.time}</time></div>
                    <div className="message-text">{message.content}</div>
                    {message.role === "assistant" && <button className="speak-button" onClick={() => speak(message.content)}>▶ Listen</button>}
                  </div>
                  {message.role === "user" && <div className="user-avatar">Y</div>}
                </article>
              ))}
              {loading && <div className="thinking-row"><div className="assistant-avatar">S<span>✳</span></div><div><div className="message-author">SALAM SALAM AI IS THINKING</div><div className="thinking-dots"><i /><i /><i /></div></div></div>}
              <div ref={endRef} />
            </div>
          )}
        </section>

        <footer className="composer-wrap">
          {notice && <div className="inline-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss notice">×</button></div>}
          <form className="composer" onSubmit={(event) => { event.preventDefault(); handleSend(); }}>
            <textarea ref={inputRef} rows={1} value={input} onChange={(event) => setInput(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); handleSend(); } }} placeholder="What's on your mind?" />
            <div className="composer-bottom">
              <span>↵ ENTER TO SEND <i>·</i> SHIFT + ENTER FOR A NEW LINE</span>
              <div className="composer-actions">
                <button type="button" className={"voice-button " + (listening ? "voice-active" : "")} onClick={toggleVoiceInput} aria-label="Speak your message" title="Speak your message">{listening ? "●" : "🎙"}</button>
                <button type="submit" disabled={!input.trim() || loading} aria-label="Send message">↑</button>
              </div>
            </div>
          </form>
          <p className="privacy-note">SALAM SALAM AI CAN MAKE MISTAKES. KEEP YOUR OWN JUDGMENT CLOSE.</p>
        </footer>
      </main>
    </div>
  );
}
