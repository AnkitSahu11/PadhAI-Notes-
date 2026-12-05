import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
const EMBED_BATCH_SIZE = 20;
const MAX_RETRIES = 4;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getRetryDelayMs(attempt, retryAfterHeader) {
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader);
    if (!Number.isNaN(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, 15000);
    }
  }
  const base = 600 * 2 ** attempt;
  const jitter = Math.floor(Math.random() * 250);
  return Math.min(base + jitter, 15000);
}

function requireGeminiKey() {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      'GEMINI_API_KEY is not configured on the server. Add it to server/.env and restart.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }
  return env.GEMINI_API_KEY;
}

async function fetchWithRetry(url, init) {
  let lastError;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const response = await fetch(url, init);

    if (response.ok) {
      return response;
    }

    const retryable = response.status === 429 || response.status >= 500;
    const errorText = await response.text().catch(() => '');

    let parsedMessage = '';
    try {
      const parsed = JSON.parse(errorText);
      parsedMessage = parsed?.error?.message || '';
    } catch {
      parsedMessage = errorText;
    }

    if (!retryable || attempt === MAX_RETRIES) {
      if (response.status === 401 || response.status === 403) {
        throw new AppError(
          `Gemini API authentication failed: ${parsedMessage || 'check GEMINI_API_KEY in server/.env.'}`,
          502,
          'AI_AUTH_ERROR'
        );
      }
      if (response.status === 429) {
        throw new AppError(
          'Gemini API rate limit reached. Please wait a moment and try again.',
          429,
          'AI_RATE_LIMITED'
        );
      }
      throw new AppError(
        `AI provider request failed (${response.status}): ${parsedMessage || 'unknown error'}`,
        502,
        'AI_PROVIDER_ERROR'
      );
    }

    lastError = new Error(parsedMessage || `HTTP ${response.status}`);
    const delay = getRetryDelayMs(attempt, response.headers.get('retry-after'));
    await sleep(delay);
  }

  throw lastError;
}

const geminiProvider = {
  async embedTexts(texts, { taskType = 'RETRIEVAL_DOCUMENT', onBatchProgress } = {}) {
    const apiKey = requireGeminiKey();
    if (!texts || texts.length === 0) return [];

    const modelPath = `models/${env.GEMINI_EMBEDDING_MODEL}`;
    const embeddings = [];

    for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBED_BATCH_SIZE);
      const requests = batch.map((text) => ({
        model: modelPath,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: env.EMBEDDING_DIMENSIONS,
      }));

      const url = `${GEMINI_BASE_URL}/${modelPath}:batchEmbedContents`;
      const response = await fetchWithRetry(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({ requests }),
      });

      const data = await response.json();
      const batchEmbeddings = (data?.embeddings || []).map((item) => item.values || []);

      if (batchEmbeddings.length !== batch.length) {
        throw new AppError(
          'Embedding provider returned an unexpected number of vectors.',
          502,
          'AI_EMBEDDING_MISMATCH'
        );
      }

      embeddings.push(...batchEmbeddings);

      if (typeof onBatchProgress === 'function') {
        await onBatchProgress(embeddings.length, texts.length);
      }

      // Gentle pacing between batches to avoid bursting rate limits
      if (i + EMBED_BATCH_SIZE < texts.length) {
        await sleep(120);
      }
    }

    return embeddings;
  },

  async generateText({ systemInstruction, messages, temperature = 0.2, maxOutputTokens = 1200 }) {
    const apiKey = requireGeminiKey();
    const modelPath = `models/${env.GEMINI_CHAT_MODEL}`;
    const url = `${GEMINI_BASE_URL}/${modelPath}:generateContent`;

    const contents = messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const body = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
      ...(systemInstruction
        ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
        : {}),
    };

    const response = await fetchWithRetry(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
    });

    const data = await response.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text || '').join('').trim();

    if (!text) {
      throw new AppError('AI provider returned an empty response.', 502, 'AI_EMPTY_RESPONSE');
    }

    return text;
  },

  async *streamText({
    systemInstruction,
    messages,
    temperature = 0.2,
    maxOutputTokens = 1400,
    signal,
  }) {
    const apiKey = requireGeminiKey();
    const modelPath = `models/${env.GEMINI_CHAT_MODEL}`;
    const url = `${GEMINI_BASE_URL}/${modelPath}:streamGenerateContent?alt=sse`;

    const contents = messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const body = {
      contents,
      generationConfig: {
        temperature,
        maxOutputTokens,
      },
      ...(systemInstruction
        ? { systemInstruction: { parts: [{ text: systemInstruction }] } }
        : {}),
    };

    const response = await fetchWithRetry(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(body),
      signal,
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr || jsonStr === '[DONE]') continue;

          try {
            const payload = JSON.parse(jsonStr);
            const parts = payload?.candidates?.[0]?.content?.parts || [];
            const chunk = parts.map((p) => p.text || '').join('');
            if (chunk) {
              yield chunk;
            }
          } catch {
            // Ignore partial/keepalive JSON lines
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};

// Swappable AI service facade: swap `activeProvider` to change LLM/embedding vendor.
let activeProvider = geminiProvider;

export function setAiProvider(provider) {
  activeProvider = provider;
}

export const aiService = {
  embedTexts: (texts, opts) => activeProvider.embedTexts(texts, opts),
  generateText: (opts) => activeProvider.generateText(opts),
  streamText: (opts) => activeProvider.streamText(opts),
};
