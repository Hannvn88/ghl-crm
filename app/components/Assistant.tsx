// app/components/Assistant.tsx
// Floating AI-assistant chat widget, bottom-right, on every internal page.
// The launcher button now shows for EVERYONE, including read-only guests --
// but only logged-in owners get the actual chat. A guest who opens it sees
// a short "owner-only" panel with a Log in call-to-action instead (the
// /api/assistant route also enforces this server-side). Talks to
// /api/assistant, which runs the Groq function-calling loop and executes
// CRM actions as the logged-in user.
"use client";

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, X, Send, Bot, Loader2, Lock } from 'lucide-react';
import { useAuth } from './AuthProvider';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export default function Assistant() {
  const { userId, loading } = useAuth();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Keep the message list scrolled to the newest message.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  // Still resolving auth -> render nothing yet (avoids a flash of the
  // wrong state). Once resolved, guests get the launcher + a locked panel;
  // owners get the full chat.
  if (loading) return null;
  const isGuest = !userId;

  const send = async () => {
    const text = input.trim();
    if (text === '' || sending) return;

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setInput('');
    setSending(true);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Send the running user/assistant history; the API prepends its
        // own system prompt and handles the tool-calling internally.
        body: JSON.stringify({ messages: nextMessages }),
      });
      const data = await res.json();
      const reply =
        data.reply ?? data.error ?? 'Sorry, something went wrong. Please try again.';
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Sorry, I could not reach the server.' },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Floating launcher (collapsed state). A labelled pill rather than a
          bare icon so it reads clearly as "the AI", is a large, easy tap
          target, and keeps a visible text label for accessibility. Shown to
          everyone -- guests included. */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open AI assistant"
          aria-haspopup="dialog"
          aria-expanded={open}
          className="group fixed bottom-6 right-6 z-[60] inline-flex items-center gap-2 h-12 pl-4 pr-5 rounded-full bg-black text-white text-sm font-medium shadow-[0_10px_30px_-6px_rgba(0,0,0,0.35)] ring-1 ring-white/10 hover:bg-black/90 hover:-translate-y-0.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-black/30 focus-visible:ring-offset-2 focus-visible:ring-offset-[#fafafa]"
        >
          <Sparkles className="w-[18px] h-[18px] transition-transform group-hover:rotate-12" />
          Ask AI
        </button>
      )}

      {/* Guest state: launcher opens a short owner-only panel instead of the
          chat -- clicking it "says it's only available to owner / log in". */}
      {open && isGuest && (
        <div
          role="dialog"
          aria-label="AI assistant"
          className="fixed bottom-6 right-6 z-[60] w-[calc(100vw-3rem)] sm:w-80 bg-white rounded-[16px] shadow-2xl border border-black/[0.06] overflow-hidden"
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-black text-white flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-black">AI Assistant</span>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="p-1.5 rounded-lg text-black/50 hover:bg-black/[0.04] hover:text-black"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-5 text-center">
            <div className="mx-auto mb-3 w-10 h-10 rounded-full bg-black/[0.04] text-black/60 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-black">Owner-only feature</p>
            <p className="text-[13px] text-black/50 mt-1.5 leading-relaxed">
              The AI assistant can create contacts, book appointments, and run workflows. Log in as
              the owner to use it.
            </p>
            <Link
              href="/login"
              className="mt-4 inline-flex w-full items-center justify-center px-4 py-2.5 bg-black text-white text-[13px] font-medium rounded-full hover:bg-black/85"
            >
              Log in
            </Link>
          </div>
        </div>
      )}

      {/* Expanded chat panel -- owners only */}
      {open && !isGuest && (
        <div className="fixed bottom-6 right-6 z-[60] w-[calc(100vw-3rem)] sm:w-96 h-[32rem] max-h-[calc(100vh-3rem)] bg-white rounded-[16px] shadow-2xl border border-black/[0.06] flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-black/[0.06]">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-black text-white flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium text-black">Assistant</span>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close assistant"
              className="p-1.5 rounded-lg text-black/50 hover:bg-black/[0.04] hover:text-black"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-sm text-black/40 text-center mt-8 px-4">
                Ask me to create a contact, book an appointment, add a tag, move a deal, or set up a
                workflow.
              </div>
            )}
            {messages.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={
                    m.role === 'user'
                      ? 'max-w-[85%] bg-black text-white rounded-full rounded-br-sm px-3 py-2 text-sm whitespace-pre-wrap'
                      : 'max-w-[85%] bg-black/[0.04] text-black rounded-lg rounded-bl-sm px-3 py-2 text-sm whitespace-pre-wrap'
                  }
                >
                  {m.content}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start">
                <div className="bg-black/[0.04] rounded-lg px-3 py-2">
                  <Loader2 className="w-4 h-4 text-black/40 animate-spin" />
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="border-t border-black/[0.06] p-3 flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                // Enter sends; Shift+Enter makes a newline.
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
              rows={1}
              placeholder="Message the assistant..."
              className="flex-1 resize-none border border-black/10 rounded-[10px] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black focus:border-transparent max-h-24"
            />
            <button
              onClick={send}
              disabled={sending || input.trim() === ''}
              aria-label="Send"
              className="w-9 h-9 shrink-0 rounded-lg bg-black text-white flex items-center justify-center hover:bg-black/85 disabled:opacity-40 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
