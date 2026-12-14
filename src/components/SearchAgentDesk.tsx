import React, { useRef, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowUpRight,
  CheckCircle2,
  Globe,
  Newspaper,
  Search,
  Send,
  ShieldCheck,
  Square,
} from 'lucide-react';

type AgentMode = 'events' | 'news' | 'fact_check';

interface GroundingSource {
  index: number;
  title: string;
  uri: string;
}

interface GroundingSupport {
  text: string;
  sourceIndices: number[];
}

interface GroundingPayload {
  sources: GroundingSource[];
  webSearchQueries: string[];
  groundingSupports: GroundingSupport[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  mode: AgentMode;
  text: string;
  grounding?: GroundingPayload;
  timestamp: string;
}

const STARTER_INQUIRIES: Array<{ mode: AgentMode; title: string; prompt: string }> = [
  {
    mode: 'events',
    title: 'Nepal Road & Weather Briefing',
    prompt: 'What are the latest highway, road, or weather updates affecting travel around Kathmandu Valley and Pokhara today?',
  },
  {
    mode: 'news',
    title: 'Cite Today’s Top News',
    prompt: 'Summarize the biggest global technology and mobility news headlines today with cited sources.',
  },
  {
    mode: 'fact_check',
    title: 'Verify a Claim',
    prompt: 'Fact-check this claim: Nepal completed and opened the Kathmandu-Terai Fast Track Expressway to full public traffic.',
  },
];

export function SearchAgentDesk({ hasGemini }: { hasGemini: boolean }) {
  const [mode, setMode] = useState<AgentMode>('events');
  const [input, setInput] = useState('');
  const [useUrlContext, setUseUrlContext] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const selectedGrounding: GroundingPayload | undefined =
    messages.find((m) => m.id === activeMessageId && m.role === 'model')?.grounding ??
    [...messages].reverse().find((m) => m.role === 'model' && m.grounding)?.grounding;

  const submitQuery = async (overridePrompt?: string, overrideMode?: AgentMode) => {
    const query = (overridePrompt ?? input).trim();
    const effectiveMode = overrideMode ?? mode;
    if (!query || isStreaming) return;

    setError(null);
    if (!overridePrompt) setInput('');
    if (overrideMode) setMode(overrideMode);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      mode: effectiveMode,
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const assistantId = `m_${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'model',
      mode: effectiveMode,
      text: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    const historyPayload = messages.map((m) => ({ role: m.role, text: m.text }));
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setActiveMessageId(assistantId);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/agent/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: effectiveMode,
          message: query,
          history: historyPayload,
          useUrlContext,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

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
            grounding?: GroundingPayload;
            error?: string;
          };

          if (payload.type === 'delta' && payload.text) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + payload.text } : m))
            );
          } else if (payload.type === 'done' && payload.grounding) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, grounding: payload.grounding } : m))
            );
          } else if (payload.type === 'error') {
            throw new Error(payload.error || 'Search grounding stream error.');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Unable to reach live search service.';
        setError(msg);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.text.length > 0));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const stopStream = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8">
      {!hasGemini && (
        <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Live Google Search grounding requires <code className="font-mono">GEMINI_API_KEY</code> in AI Studio{' '}
          <strong>Settings &gt; Secrets</strong>.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Editorial Research & Fact-Check Thread */}
        <div className="lg:col-span-8 space-y-6">
          <div className="border-b border-stone-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-mono tracking-wider text-stone-500">
                REAL-TIME GOOGLE SEARCH GROUNDING
              </p>
              <h1 className="text-3xl font-semibold text-stone-900 mt-1" style={{ textWrap: 'balance' }}>
                Current Events, News &amp; Fact-Check Desk
              </h1>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-stone-100 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setMode('events')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'events' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Globe className="w-3.5 h-3.5 inline mr-1.5" />
                Current Events
              </button>
              <button
                type="button"
                onClick={() => setMode('news')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'news' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Newspaper className="w-3.5 h-3.5 inline mr-1.5" />
                Recent News
              </button>
              <button
                type="button"
                onClick={() => setMode('fact_check')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'fact_check' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 inline mr-1.5" />
                Fact-Check
              </button>
            </div>
          </div>

          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-stone-600 text-base leading-relaxed max-w-2xl">
                Ask about unfolding global or Nepal current events, request recent breaking news with primary reporting links, or paste any claim or URL to verify against live Google Search results.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                {STARTER_INQUIRIES.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => void submitQuery(item.prompt, item.mode)}
                    className="text-left rounded-xl border border-stone-200 bg-white p-4 hover:border-stone-400 transition-colors"
                  >
                    <span className="text-xs font-mono text-[#1D4ED8]">{item.mode.replace('_', ' ')}</span>
                    <p className="font-semibold text-stone-900 text-sm mt-1">{item.title}</p>
                    <p className="text-xs text-stone-600 mt-1.5 line-clamp-3">{item.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {messages.map((msg) => (
                <article
                  key={msg.id}
                  onClick={() => msg.role === 'model' && setActiveMessageId(msg.id)}
                  className={`rounded-xl border p-5 transition-colors ${
                    msg.role === 'user'
                      ? 'border-stone-200 bg-stone-50'
                      : activeMessageId === msg.id
                      ? 'border-[#1D4ED8]/40 bg-white'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-stone-500 mb-3">
                    <span className="font-medium text-stone-700">
                      {msg.role === 'user' ? 'Inquiry' : 'Grounded Briefing'}
                      <span aria-hidden="true"> · </span>
                      <span>{msg.mode.replace('_', ' ')}</span>
                    </span>
                    <span className="font-mono tabular-nums">{msg.timestamp}</span>
                  </div>

                  {msg.role === 'user' ? (
                    <p className="text-stone-900 text-base font-medium leading-relaxed">{msg.text}</p>
                  ) : (
                    <div className="prose prose-stone max-w-[68ch] text-[15px] leading-relaxed">
                      {msg.text ? (
                        <Markdown remarkPlugins={[remarkGfm]}>{msg.text}</Markdown>
                      ) : (
                        <span className="text-stone-400 text-sm">Searching live web sources...</span>
                      )}
                    </div>
                  )}

                  {msg.grounding && msg.grounding.sources.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-stone-100 flex flex-wrap gap-3 text-xs text-stone-600">
                      <span className="font-medium text-stone-800">
                        {msg.grounding.sources.length} cited sources
                      </span>
                      <span aria-hidden="true">·</span>
                      {msg.grounding.sources.slice(0, 3).map((s) => (
                        <a
                          key={s.index}
                          href={s.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#1D4ED8] hover:underline inline-flex items-center gap-0.5 truncate max-w-[200px]"
                        >
                          [{s.index}] {s.title}
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitQuery();
            }}
            className="rounded-xl border border-stone-300 bg-white p-3 space-y-3"
          >
            <textarea
              rows={3}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === 'fact_check'
                  ? 'Paste a claim, headline, or URL to verify against Google Search...'
                  : 'Ask about current events, Nepal travel advisories, or recent news...'
              }
              className="w-full resize-none text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-stone-100 flex-wrap">
              <label className="inline-flex items-center gap-2 text-xs text-stone-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useUrlContext}
                  onChange={(e) => setUseUrlContext(e.target.checked)}
                  className="rounded border-stone-300"
                />
                Read pasted article URLs (URL Context)
              </label>

              <div className="flex items-center gap-2">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setError(null);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900"
                  >
                    Clear Thread
                  </button>
                )}
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStream}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-stone-900 text-white"
                  >
                    <Square className="w-3.5 h-3.5" />
                    Stop
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Search &amp; Verify
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>

        {/* Right: Evidence & Source Ledger Margin Rail */}
        <aside className="lg:col-span-4 rounded-xl border border-stone-200 bg-white p-5 space-y-5 lg:sticky lg:top-6">
          <div className="border-b border-stone-100 pb-3">
            <h2 className="text-lg font-semibold text-stone-900">Source &amp; Evidence Ledger</h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Live search queries and cited web pages returned by Google Search grounding.
            </p>
          </div>

          {!selectedGrounding ? (
            <div className="py-8 text-center text-sm text-stone-500 space-y-2">
              <Search className="w-5 h-5 mx-auto text-stone-400" />
              <p>Verified web sources and search queries from your inquiry will appear here.</p>
            </div>
          ) : (
            <div className="space-y-5">
              {selectedGrounding.webSearchQueries.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono text-stone-500 mb-2">Queries Executed</h3>
                  <ul className="space-y-1.5">
                    {selectedGrounding.webSearchQueries.map((q, idx) => (
                      <li key={idx} className="text-xs font-mono text-stone-700 bg-stone-50 px-2.5 py-1.5 rounded border border-stone-200">
                        {q}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <h3 className="text-xs font-mono text-stone-500 mb-2">
                  Cited Web Sources ({selectedGrounding.sources.length})
                </h3>
                {selectedGrounding.sources.length === 0 ? (
                  <p className="text-xs text-stone-500">No external web citations returned for this turn.</p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {selectedGrounding.sources.map((src) => (
                      <li key={src.index} className="py-2.5">
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group block"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-stone-900 group-hover:text-[#1D4ED8] leading-snug">
                              <span className="font-mono text-[#1D4ED8] mr-1.5">[{src.index}]</span>
                              {src.title}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#1D4ED8] shrink-0 mt-0.5" />
                          </div>
                          <p className="text-[11px] font-mono text-stone-500 truncate mt-0.5">{src.uri}</p>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {selectedGrounding.groundingSupports.length > 0 && (
                <div>
                  <h3 className="text-xs font-mono text-stone-500 mb-2">Claim-to-Source Attribution</h3>
                  <ul className="space-y-2">
                    {selectedGrounding.groundingSupports.slice(0, 6).map((sup, i) => (
                      <li key={i} className="text-xs text-stone-700 bg-stone-50 p-2.5 rounded-lg border border-stone-200">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 mb-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Supported by {sup.sourceIndices.map((n) => `[${n}]`).join(', ')}
                        </div>
                        <p className="leading-relaxed">{sup.text}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
