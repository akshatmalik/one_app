'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { Send, Sparkles, MessageCircle, Loader2, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Game } from '../lib/types';
import { coachSnapshot, coachQuestions, type CoachPlanning } from '../lib/coach-context';
import { viewLabel } from './GamingNavigation';
import { AgentExecutors } from '../lib/ai-actions';
import { useAIAgent } from '../hooks/useAIAgent';
import { ImportPlan, type PlanTools } from './ImportPlan';
import { AIActionCard } from './AIActionCard';

interface AIChatTabProps {
  planning: CoachPlanning;
  allGames: Game[];
  executors: AgentExecutors;
  tools: PlanTools;
  minimized: boolean;
  onMinimize: () => void;
  onBack: () => void;
}

export function AIChatTab({ planning, allGames, executors, tools, onBack, minimized, onMinimize }: AIChatTabProps) {
  const storageKey = 'ga-assistant-' + (tools.userId ?? 'local-user');
  const [mode, setMode] = useState<'Chat' | 'Paste plan' | 'History'>('Chat');
  const [preferences,setPreferences] = useState(() => {
    try { return localStorage.getItem(storageKey) ?? ''; } catch { return ''; }
  });
  const [receipts,setReceipts] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey + '-history') ?? '[]');
      return Array.isArray(saved) ? saved.filter(s=>typeof s === 'string') : [];
    } catch { return []; }
  });
  const [archive,setArchive] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey+'-chats') ?? '[]');
      return Array.isArray(saved) ? saved.filter(s=>typeof s==='string') : [];
    } catch { return []; }
  });
  const [warning,setWarning] = useState('');
  function persist(key: string, value: string) {
    try { localStorage.setItem(storageKey + key, value); }
    catch { setWarning('Storage unavailable. Changes to preferences or history last only while open.'); }
  }
  function record(line: string) {
    const next = [new Date().toLocaleString() + '\n' + line, ...receipts].slice(0,40);
    setReceipts(next);
    persist('-history', JSON.stringify(next));
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [includeNotes, setIncludeNotes] = useState(false);
  const [includeBudget, setIncludeBudget] = useState(planning.view === 'buy-queue');
  const snapshot = useMemo(() => coachSnapshot(allGames, planning, includeNotes, includeBudget),
    [allGames, planning, includeNotes, includeBudget]);
  const {
    messages,
    isLoading,
    pending,
    sendMessage,
    confirmPending,
    cancelPending,
    updatePendingActions,
    resetChat,
  } = useAIAgent({
    context: { snapshot, allGames, preferences },
    record,
    games: allGames,
    executors,
  });

  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when new messages or a confirmation card arrive
  useEffect(() => {
    if (messages.length > 1 && !pending) messagesEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, pending, isLoading]);

  const back = useRef(onBack);
  back.current = onBack;
  const close = (minimize = false) => {
    back.current = minimize ? onMinimize : onBack;
    if (window.history.state?.gamingAssistant) window.history.back();
    else back.current();
  };
  // Keep the underlying screen mounted and let phone Back dismiss this layer.

  useEffect(() => {
    if (minimized) return;
    const panel = dialog.current!;
    panel.showModal();
    const top = window.scrollY;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!window.history.state?.gamingAssistant) {
      window.history.pushState({ gamingAssistant: true }, '', window.location.href);
    }
    function onPop() { back.current(); }
    window.addEventListener('popstate',onPop);
    return () => {
      window.removeEventListener('popstate',onPop);
      panel.close();
      document.body.style.overflow = overflow;
      window.scrollTo(0,top);
    };
  }, [minimized]);

  const handleSend = () => {
    if (!input.trim() || isLoading || pending) return;
    sendMessage(input);
    setInput('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key !== 'Enter' || e.shiftKey) return;
    // Keep the phone keyboard's Return key available for multiline instructions.
    if (e.ctrlKey || e.metaKey || !window.matchMedia('(pointer: coarse)').matches) {
      e.preventDefault();
      handleSend();
    }
  };

  const suggestedQuestions = coachQuestions(snapshot);
  const hasNotes = planning.focus?.playLogs?.some(log => log.notes?.trim());

  return (
    <dialog
      ref={dialog} onCancel={e=>{e.preventDefault(); close();}} aria-label="OneApp Assistant"
      className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-3xl bg-[#0e0e18] p-0 text-white shadow-xl backdrop:bg-black/75 backdrop:backdrop-blur-sm sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-white/10"
    >
      <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 px-3 py-2 border-b border-white/10 bg-gradient-to-r from-purple-500/10 to-pink-500/10">
          <button
            onClick={() => close()}
            className="flex items-center gap-1 rounded-lg bg-white/10 px-2 py-3 text-xs font-semibold"
            aria-label="Go back"
          >
            <ArrowLeft size={16} /> Back
          </button>

        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-white">OneApp Assistant</h2>
          <p className="truncate text-xs text-purple-200">
            {viewLabel(planning.view)} · {planning.focus?.name ?? 'Your plan'} · {planning.minutes} min tonight
          </p>
        </div>
        <button className="min-h-10 px-1 text-xs text-violet-200" onClick={()=>close(true)}>Minimize</button>
      </div>
      <div className="flex shrink-0 gap-1 border-b border-white/10 p-2 text-sm">
        {(['Chat','Paste plan','History'] as const).map(tab=><button key={tab} disabled={!!pending && tab !== 'Chat'} aria-pressed={mode===tab} onClick={()=>setMode(tab)}
          className="min-h-11 flex-1 rounded-lg text-white/65 aria-pressed:bg-violet-400/15 aria-pressed:text-violet-200">{tab}</button>)}
      </div>
      {warning && <p role="status" className="px-3 text-xs text-amber-200">{warning}</p>}
      <div hidden={mode!=='Paste plan'} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-12">
        <ImportPlan tools={tools} games={allGames} purchases={planning.purchases} today={planning.today}
          pace={planning.weeklyHours} preferences={preferences} record={record} executors={executors}/>
      </div>
      {mode==='History' && <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <label className="block text-sm">Preferences shared with Assistant
          <textarea className="mt-2 w-full rounded-xl bg-white/5 p-3 text-base" rows={3} maxLength={1000}
            placeholder="Prefer PS Plus. Wait for sales unless I say otherwise."
            value={preferences} onChange={e=>{setPreferences(e.target.value);persist('',e.target.value);}} />
        </label>
        <p className="text-xs text-white/60">Saved on this device. Clear the field to forget these preferences. Pasted conversations are not saved here.</p>
        <h3 className="text-sm">Saved conversations</h3>
        {!archive.length && <p className="text-xs text-white/60">Use Save chat on a conversation to keep a copy here.</p>}
        {archive.map((chat,i)=><details key={i} className="rounded-xl bg-white/5 p-3 text-sm">
          <summary className="cursor-pointer truncate">{chat.split('\n')[0]}</summary>
          <p className="whitespace-pre-wrap break-words py-2">{chat}</p>
          <button onClick={()=>{const next=archive.filter((_,j)=>j!==i);setArchive(next);persist('-chats',JSON.stringify(next));}} className="text-violet-200">Delete saved chat</button>
        </details>)}
        <div className="flex justify-between text-sm"><h3>Recent actions</h3>
          {!!receipts.length && <button onClick={()=>{setReceipts([]);persist('-history','[]');}} className="text-violet-200">Clear history</button>}
        </div>
        {!receipts.length && <p className="text-sm text-white/60">No confirmed actions yet.</p>}
        {receipts.map((line,i)=><p key={i} className="whitespace-pre-wrap break-words rounded-xl bg-white/5 p-3 text-sm">{line}</p>)}
      </div>}
      {mode==='Chat' && <>
      {messages.length === 1 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-white/10 px-4 py-3 text-xs text-white/65">
          <span>Using library, play history & plans</span>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={includeBudget} onChange={e => setIncludeBudget(e.target.checked)} />
            Include budget & prices
          </label>
          {hasNotes && (
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeNotes} onChange={e => setIncludeNotes(e.target.checked)} />
              Include last 3 play notes
            </label>
          )}
        </div>
      )}

      {messages.length > 1 && !pending && !isLoading && <div className="flex justify-end">
        <button className="px-4 py-2 text-xs text-violet-200" onClick={()=>{
          const next = [messages.slice(1).map(m=>(m.role==='user'?'You':'Assistant')+' · '+m.content).join('\n\n'),...archive].slice(0,10);
          setArchive(next);
          persist('-chats',JSON.stringify(next));
          setMode('History');
        }}>Save chat</button>
        <button className="self-end px-4 py-2 text-xs text-violet-200" onClick={()=>{resetChat(); setInput('');setIncludeNotes(false);}}>New chat</button></div>}
      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4" aria-live="polite">
        <AnimatePresence>
          {messages.map((message) => (
            <motion.div
              key={message.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  message.role === 'user'
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white'
                    : 'bg-white/10 text-white border border-white/5'
                }`}
              >
                {message.role === 'assistant' && (
                  <div className="flex items-center gap-2 mb-2">
                    <MessageCircle size={16} className="text-purple-400" />
                    <span className="text-xs text-purple-300 font-medium">Assistant</span>
                  </div>
                )}
                <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{message.content}</p>
                <p className="text-xs text-white/30 mt-1">
                  {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

      {/* Suggested Questions */}
      {messages.length <= 1 && !isLoading && !pending && (
        <div className="pt-4 pb-3">
          <p className="text-xs text-white/60 mb-2">Ask now</p>
          <div className="flex flex-wrap gap-2">
            {suggestedQuestions.map((question, index) => (
              <button
                key={index}
                onClick={() => sendMessage(question)}
                className="text-left text-xs px-3 py-2.5 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white rounded-xl transition-colors border border-white/10"
              >
                {question}
              </button>
            ))}
          </div>
        </div>
      )}

        {/* Pending action confirmation card */}
        {pending && (
          <motion.div ref={node => node?.scrollIntoView({block: 'nearest'})} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
            <AIActionCard
              actions={pending.actions}
              games={allGames}
              isLoading={isLoading}
              onConfirm={confirmPending}
              onCancel={cancelPending}
              onChange={updatePendingActions}
            />
          </motion.div>
        )}

        {isLoading && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex justify-start"
          >
            <div className="bg-white/10 rounded-2xl px-4 py-3 flex items-center gap-2 border border-white/5">
              <Loader2 size={16} className="text-purple-400 animate-spin" />
              <span className="text-sm text-white/70">Working on it...</span>
            </div>
          </motion.div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2 border-t border-white/10 bg-[#0a0a0a]">
        <div className="flex gap-3 items-end">
          <textarea
            ref={inputRef}
            rows={2}
            aria-label="Message Assistant"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyPress}
            placeholder="Ask about your gaming, or tell me to do something..."
            className="min-w-0 flex-1 resize-none px-4 py-2 bg-white/5 border border-white/10 rounded-2xl text-white text-base placeholder-white/40 focus:outline-none focus:border-purple-500/50 focus:bg-white/10 transition-colors"
            disabled={isLoading || !!pending}
          />
          <button
            onClick={handleSend}
            aria-label="Send message" disabled={!input.trim() || isLoading || !!pending}
            className="px-4 py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed text-white rounded-2xl transition-all font-medium flex items-center gap-2 shadow-lg disabled:shadow-none"
          >
            <Send size={20} />
          </button>
        </div>
        <p className="text-xs text-white/60 mt-2 text-center">
          {pending ? 'Review or cancel the suggested changes to keep chatting.' : 'Only confirmed changes are saved.'}
        </p>
      </div>
      </>}
      </div>
    </dialog>
  );
}
