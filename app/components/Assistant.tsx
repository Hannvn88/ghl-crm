// app/components/Assistant.tsx
// Floating AI-assistant chat widget, bottom-right, on every internal page.
// Only rendered for logged-in users (the API also enforces this) -- the
// read-only demo visitor never sees it. Talks to /api/assistant, which
// runs the Groq function-calling loop and executes CRM actions as the
// logged-in user.
"use client";

import { useState, useRef, useEffect } from 'react';
import { Sparkles, X, Send, Bot, Loader2 } from 'lucide-react';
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

  // Not logged in (or still resolving auth) -> no widget at all.
  if (loading || !userId) return null;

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
      {/* Floating action button (collapsed state) */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Open AI assistant"
          className="fixed bottom-5 right-5 z-[60] w-12 h-12 rounded-full bg-black text-white flex items-center justify-center shadow-lg hover:bg-black/85 transition-colors"
        >
          <Sparkles className="w-5 h-5" />
        </button>
      )}

      {/* Expanded chat panel */}
      {open && (
        <div className="fixed bottom-5 right-5 z-[60] w-[calc(100vw-2.5rem)] sm:w-96 h-[32rem] max-h-[calc(100vh-2.5rem)] bg-white rounded-[16px] shadow-2xl border border-black/[0.06] flex flex-col overflow-hidden">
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
