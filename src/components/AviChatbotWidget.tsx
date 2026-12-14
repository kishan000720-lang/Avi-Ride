import React, { useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MessageSquare, Send, Square, X, ArrowUpRight } from 'lucide-react';
import { getAppStrings, type AppLang } from '../lib/i18n';

interface ChatTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: Array<{ index: number; title: string; uri: string }>;
}

export function AviChatbotWidget({
  hasGemini,
  rideContext,
  lang = 'en',
}: {
  hasGemini: boolean;
  rideContext?: string;
  lang?: AppLang;
}) {
  const t = getAppStrings(lang);
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const sendMessage = async (promptOverride?: string) => {
    const query = (promptOverride ?? input).trim();
    if (!query || isStreaming) return;

    setError(null);
    if (!promptOverride) setInput('');

    const userTurn: ChatTurn = { id: `u_${Date.now()}`, role: 'user', text: query };
    const botId = `b_${Date.now() + 1}`;
    const botTurn: ChatTurn = { id: botId, role: 'model', text: '' };

    const history = turns
      .filter((item) => item.text.trim().length > 0)
      .map((item) => ({ role: item.role, text: item.text }));

    setTurns((prev) => [...prev, userTurn, botTurn]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/agent/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'chatbot',
          message: query,
          history,
          rideContext,
          language: lang,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Chat request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Streaming unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const evt of events) {
          const line = evt.trim();
          if (!line.startsWith('data:')) continue;
          const payload = JSON.parse(line.slice(5).trim()) as {
            type: 'delta' | 'done' | 'error';
            text?: string;
            grounding?: { sources?: Array<{ index: number; title: string; uri: string }> };
            error?: string;
          };

          if (payload.type === 'delta' && payload.text) {
            setTurns((prev) =>
              prev.map((item) => (item.id === botId ? { ...item, text: item.text + payload.text } : item))
            );
          } else if (payload.type === 'done' && payload.grounding?.sources?.length) {
            setTurns((prev) =>
              prev.map((item) =>
                item.id === botId ? { ...item, sources: payload.grounding?.sources } : item
              )
            );
          } else if (payload.type === 'error') {
            throw new Error(payload.error || 'Assistant stream failed.');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setError(err instanceof Error ? err.message : 'Unable to reach Avi Ride AI.');
        setTurns((prev) => prev.filter((item) => item.id !== botId || item.text.length > 0));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-3 text-xs font-semibold text-white shadow-lg hover:bg-stone-800 whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4 text-[#C81E32]" />
          {t.chat.button}
        </button>
      ) : (
        <section
          aria-label="Avi Ride AI Chatbot"
          className="w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-stone-200 bg-white shadow-2xl flex flex-col overflow-hidden"
        >
          <header className="flex items-center justify-between px-4 py-3 bg-stone-900 text-white">
            <div>
              <h3 className="text-sm font-semibold">{t.chat.title}</h3>
              <p className="text-[11px] text-stone-300">{t.chat.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-stone-300 hover:text-white"
              aria-label="Close AI Chatbot"
            >
              <X className="w-4 h-4" />
            </button>
          </header>

          {!hasGemini && (
            <div className="bg-amber-50 border-b border-amber-200 px-3 py-2 text-[11px] text-amber-900">
              Add <code className="font-mono">GEMINI_API_KEY</code> in Settings &gt; Secrets to enable live AI replies.
            </div>
          )}

          <div className="h-[320px] overflow-y-auto p-3 space-y-3 bg-stone-50">
            <div className="rounded-xl px-3 py-2 text-xs leading-relaxed bg-white border border-stone-200 text-stone-800 mr-4">
              {t.chat.welcome}
            </div>

            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`rounded-xl px-3 py-2 text-xs leading-relaxed ${
                  turn.role === 'user'
                    ? 'bg-[#C81E32] text-white ml-8'
                    : 'bg-white border border-stone-200 text-stone-800 mr-4'
                }`}
              >
                {turn.role === 'user' ? (
                  <p>{turn.text}</p>
                ) : (
                  <div className="prose prose-stone prose-xs max-w-none">
                    <Markdown remarkPlugins={[remarkGfm]}>
                      {turn.text || 'Thinking...'}
                    </Markdown>
                  </div>
                )}
                {turn.sources && turn.sources.length > 0 && (
                  <div className="mt-2 pt-1.5 border-t border-stone-100 flex flex-wrap gap-2">
                    {turn.sources.slice(0, 3).map((s) => (
                      <a
                        key={s.index}
                        href={s.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[10px] text-[#1D4ED8] hover:underline"
                      >
                        [{s.index}] {s.title}
                        <ArrowUpRight className="w-2.5 h-2.5" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {turns.length === 0 && (
              <div className="space-y-1.5 pt-1">
                {t.chat.quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void sendMessage(q)}
                    className="w-full text-left rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-[11px] text-stone-700 hover:border-stone-400"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {error && (
              <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-2">
                {error}
              </p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-stone-200 bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.chat.placeholder}
              className="flex-1 rounded-lg border border-stone-300 px-3 py-1.5 text-xs text-stone-900 focus:border-[#C81E32] focus:outline-none"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setIsStreaming(false);
                }}
                className="rounded-lg bg-stone-900 px-2.5 py-1.5 text-white"
                aria-label="Stop response"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="rounded-lg bg-[#C81E32] px-2.5 py-1.5 text-white disabled:opacity-40"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            )}
          </form>
        </section>
      )}
    </div>
  );
}
