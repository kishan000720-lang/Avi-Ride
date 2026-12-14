import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(self)');
  next();
});
app.use(express.json({ limit: '1mb' }));

function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Health & config status endpoint (never exposes secrets)
app.get('/api/status', (_req, res) => {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  const hasFirebaseFile = fs.existsSync(path.resolve(__dirname, 'firebase-applet-config.json'));
  let firebaseConfig: Record<string, unknown> | null = null;
  if (hasFirebaseFile) {
    try {
      firebaseConfig = JSON.parse(
        fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
      );
    } catch {
      firebaseConfig = null;
    }
  }
  res.json({
    hasGemini,
    hasFirebaseConfig: Boolean(firebaseConfig),
    firebaseConfig,
  });
});

// Streaming Google Search-grounded Current Events, Recent News & Fact-Check Agent
app.post('/api/agent/stream', async (req, res) => {
  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use live Google Search grounding.',
    });
    return;
  }

  const { mode = 'events', message, history = [], useUrlContext = false, rideContext, language = 'en' } = req.body as {
    mode?: 'events' | 'news' | 'fact_check' | 'chatbot';
    message?: string;
    history?: Array<{ role: 'user' | 'model'; text: string }>;
    useUrlContext?: boolean;
    rideContext?: string;
    language?: 'en' | 'ne';
  };

  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Please enter a topic, news question, or claim to verify.' });
    return;
  }

  const langHint =
    language === 'ne'
      ? ' Respond in clear, natural Nepali (Devanagari script) while keeping NPR amounts and proper place names readable.'
      : '';

  const modeInstructions: Record<string, string> = {
    events:
      'You are an editorial current-events analyst for Avi Ride (PROJECT RIDE NEPAL). Use real-time Google Search results to discuss current events, Nepal & global developments, road/weather/travel updates, and cite verifiable sources clearly.' +
      langHint,
    news:
      'You are a breaking-news desk researcher. Use real-time Google Search results to summarize the latest verified news reports with dates, outlet names, and factual context. Never fabricate headlines.' +
      langHint,
    fact_check:
      'You are a rigorous fact-checking editor. Use real-time Google Search results to verify the user claim. Start with a clear Verdict line (**Verdict:** Verified / Mostly Accurate / Disputed / Unverified / Outdated), then provide supporting and contradicting evidence with dates and cited sources.' +
      langHint,
    chatbot:
      `You are the Avi Ride AI Concierge (PROJECT RIDE NEPAL). Help customers with Nepal ride booking across all 7 provinces (streets, roads, chowks, municipalities), Bike (base NPR 45 + NPR 22/km after 1.5 km) and Car (base NPR 120 + NPR 48/km after 1.5 km) fare estimates, live GPS tracking, FCM push notifications, ECDH P-256 + AES-256-GCM end-to-end encrypted notes, and ride safety (SOS 100, Share Trip). Use Google Search when asked about live Nepal road conditions, weather, or current news. Keep replies crisp, accurate, and helpful.${
        rideContext ? ` Current rider context: ${rideContext}` : ''
      }${langHint}`,
  };

  const hasUrl = /https?:\/\/[^\s]+/i.test(message);
  const tools: Array<Record<string, unknown>> = [{ googleSearch: {} }];
  if (useUrlContext && hasUrl) {
    tools.push({ urlContext: {} });
  }

  const contents = [
    ...history
      .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-10)
      .map((m) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
    { role: 'user', parts: [{ text: message.trim() }] },
  ];

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  try {
    const stream = await ai.models.generateContentStream({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        systemInstruction: modeInstructions[mode] ?? modeInstructions.events,
        tools,
      },
    });

    let lastMetadata: Record<string, unknown> | undefined;

    for await (const chunk of stream) {
      if (chunk.text) {
        res.write(`data: ${JSON.stringify({ type: 'delta', text: chunk.text })}\n\n`);
      }
      const gm = chunk.candidates?.[0]?.groundingMetadata as Record<string, unknown> | undefined;
      if (gm) {
        lastMetadata = gm;
      }
    }

    const rawChunks = Array.isArray(lastMetadata?.groundingChunks)
      ? (lastMetadata!.groundingChunks as Array<{ web?: { uri?: string; title?: string } }>)
      : [];
    const sources = rawChunks
      .map((c, index) => ({
        index: index + 1,
        title: c.web?.title || 'Web Source',
        uri: c.web?.uri || '',
      }))
      .filter((s) => Boolean(s.uri));

    const webSearchQueries = Array.isArray(lastMetadata?.webSearchQueries)
      ? (lastMetadata!.webSearchQueries as string[])
      : [];

    const groundingSupports = Array.isArray(lastMetadata?.groundingSupports)
      ? (lastMetadata!.groundingSupports as Array<{
          segment?: { text?: string };
          groundingChunkIndices?: number[];
        }>)
          .filter((s) => Boolean(s.segment?.text))
          .map((s) => ({
            text: s.segment?.text ?? '',
            sourceIndices: (s.groundingChunkIndices ?? []).map((i) => i + 1),
          }))
      : [];

    res.write(
      `data: ${JSON.stringify({
        type: 'done',
        grounding: {
          sources,
          webSearchQueries,
          groundingSupports,
        },
      })}\n\n`
    );
    res.end();
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    let friendly = raw || 'Failed to reach Google Search grounding service.';
    try {
      const outer = JSON.parse(raw) as { error?: { message?: string; code?: number; status?: string } };
      const innerStr = outer?.error?.message;
      if (innerStr) {
        try {
          const inner = JSON.parse(innerStr) as { error?: { message?: string; code?: number; status?: string } };
          const code = inner?.error?.code ?? outer?.error?.code;
          const status = inner?.error?.status ?? outer?.error?.status;
          if (code === 429 || status === 'RESOURCE_EXHAUSTED') {
            friendly = 'AI quota limit reached (429 RESOURCE_EXHAUSTED). Please wait briefly or verify your Gemini API billing/quota in Settings > Secrets.';
          } else if (code === 400 || code === 403 || status === 'PERMISSION_DENIED') {
            friendly = 'Gemini API key error. Please check your GEMINI_API_KEY in Settings > Secrets.';
          } else if (inner?.error?.message) {
            friendly = inner.error.message;
          }
        } catch {
          friendly = innerStr;
        }
      }
    } catch {
      // Keep raw string if not JSON
    }
    res.write(`data: ${JSON.stringify({ type: 'error', error: friendly })}\n\n`);
    res.end();
  }
});

// Expose generated Android project files & Firestore rules for inspection/download inside the workspace
const ALLOWED_ROOTS = ['android', 'firestore.rules', 'firebase-blueprint.json'];

function walkFiles(dir: string, baseDir: string): string[] {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else {
      results.push(rel);
    }
  }
  return results;
}

app.get('/api/android-tree', (_req, res) => {
  const files: string[] = [];
  for (const item of ALLOWED_ROOTS) {
    const target = path.resolve(__dirname, item);
    if (!fs.existsSync(target)) continue;
    const stat = fs.statSync(target);
    if (stat.isDirectory()) {
      files.push(...walkFiles(target, __dirname));
    } else {
      files.push(item);
    }
  }
  files.sort();
  res.json({ files });
});

app.get('/api/android-file', (req, res) => {
  const relPath = String(req.query.path || '');
  if (!relPath || relPath.includes('..')) {
    res.status(400).json({ error: 'Invalid path' });
    return;
  }
  const allowed = ALLOWED_ROOTS.some((root) => relPath === root || relPath.startsWith(`${root}/`));
  if (!allowed) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }
  const fullPath = path.resolve(__dirname, relPath);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  res.json({ path: relPath, content: fs.readFileSync(fullPath, 'utf8') });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Avi Ride server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
