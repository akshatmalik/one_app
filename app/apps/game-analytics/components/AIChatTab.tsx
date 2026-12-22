'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { Send, Sparkles, MessageCircle, Loader2, ArrowLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { Game } from '../lib/types';
import { coachSnapshot, coachQuestions, type CoachPlanning } from '../lib/coach-context';
import { viewLabel } from './GamingNavigation';
import { AgentExecutors } from '../lib/ai-actions';
import { useAIAgent } from '../hooks/useAIAgent';
import { AIActionCard } from './AIActionCard';

interface AIChatTabProps {
  planning: CoachPlanning;
  allGames: Game[];
  executors: AgentExecutors;
  onBack?: () => void;
}

export function AIChatTab({ planning, allGames, executors, onBack }: AIChatTabProps) {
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
  } = useAIAgent({
    context: { snapshot, allGames },
    games: allGames,
    executors,
  });

  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom when new messages or a confirmation card arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, pending, isLoading]);

  // Focus input
  useEffect(() => {
    const panel = dialog.current!;
    panel.showModal();
    inputRef.current?.focus();
    return () => panel.close();
  }, []);

  const handleSend = () => {
    if (!input.trim() || isLoading || pending) return;
    sendMessage(input);
    setInput('');
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const suggestedQuestions = coachQuestions(snapshot);
  const hasNotes = planning.focus?.playLogs?.some(log => log.notes?.trim());

  return (
    <dialog
      ref={dialog} onCancel={onBack} aria-label="AI Gaming Coach"
      className="m-auto h-[100dvh] max-h-[100dvh] w-full max-w-3xl bg-[#0e0e18] p-0 text-white shadow-xl backdrop:bg-black/75 backdrop:backdrop-blur-sm sm:max-h-[90dvh] sm:rounded-2xl sm:border sm:border-white/10"
    >
      <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-4 border-b border-white/10 bg-gradient-to-r from-purple-500/10 to-pink-500/10">
        {onBack && (
          <button
            onClick={onBack}
            className="p-2 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Go back"
          >
            <ArrowLeft size={20} className="text-white/70" />
          </button>
        )}
        <div className="p-2 bg-gradient-to-r from-purple-600/30 to-pink-600/30 rounded-lg">
          <Sparkles size={24} className="text-purple-400" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-white">AI Gaming Coach</h2>
          <p className="truncate text-xs text-purple-200">
            {viewLabel(planning.view)} · {planning.focus?.name ?? 'Your plan'} · {planning.minutes} min tonight
          </p>
        </div>
      </div>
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
                    <span className="text-xs text-purple-300 font-medium">AI Coach</span>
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

        {/* Pending action confirmation card */}
        {pending && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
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

      {/* Suggested Questions */}
      {messages.length <= 1 && !isLoading && !pending && (
        <div className="px-4 pb-3">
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

      {/* Input Area */}
      <div className="px-4 pb-6 pt-3 border-t border-white/10 bg-[#0a0a0a]">
        <div className="flex gap-3 items-end">
          <textarea
            ref={inputRef}
            rows={2}
            aria-label="Message AI Coach"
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
            className="px-6 py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 disabled:from-gray-600 disabled:to-gray-600 disabled:cursor-not-allowed text-white rounded-2xl transition-all font-medium flex items-center gap-2 shadow-lg disabled:shadow-none"
          >
            <Send size={20} />
          </button>
        </div>
        <p className="text-xs text-white/30 mt-3 text-center">
          {pending ? 'Review or cancel the suggested changes to keep chatting.' : 'Only confirmed changes are saved.'}
        </p>
      </div>
      </div>
    </dialog>
  );
}
