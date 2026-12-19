'use client';

import { useState } from 'react';
import { askHost, type Message } from '../lib/rewind-host';
import type { Entry, Memories } from '../lib/rewind';

export function RewindHost({ year, entries, memories, topic, suggestion }: {
  year: number; entries: Entry[]; memories: Memories; topic: string; suggestion: string;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function send(question: string) {
    if (busy || !question.trim()) return;
    setBusy(true);
    setError(false);
    try {
      const text = await askHost(year, entries, memories, topic, messages, question);
      setMessages([...messages, { role: 'user', text: question }, { role: 'model', text }]);
      setInput('');
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  return <details className="rw-panel text-sm">
    <summary className="cursor-pointer text-violet-200 font-semibold">✦ Talk to your Gemini host</summary>
    <p className="my-3 text-white/60">Shares this segment’s game names, genres, ratings, stats, tags and your chat with Gemini. Private memory notes and letters stay out.</p>
    {messages.map((m,i) => <p key={i} className={m.role === 'user' ? 'my-2 text-white/60' : 'my-3 text-violet-100'}>{m.text}</p>)}
    {error && <p role="alert">Gemini is unavailable. Try again or continue on your own.</p>}
    {!messages.length && <button className="rw-chip" disabled={busy} onClick={() => send(suggestion)}>{suggestion}</button>}
    <form className="flex gap-2 mt-3" onSubmit={e => { e.preventDefault(); send(input); }}>
      <input aria-label="Ask the host" placeholder="Ask the host…" className="rw-field min-w-0 flex-1" maxLength={600} value={input} onChange={e => setInput(e.target.value)} />
      <button className="rw-btn" disabled={busy || !input.trim()}>{busy ? 'Thinking…' : 'Send'}</button>
    </form>
  </details>;
}
