export const TARGET_CHUNK_TOKENS = 500;
export const CHUNK_OVERLAP_TOKENS = 80;

/**
 * Estimates LLM token count for English/technical study text.
 */
export function estimateTokenCount(text) {
  if (!text || !text.trim()) return 0;
  const trimmed = text.trim();
  const wordCount = trimmed.split(/\s+/).length;
  return Math.max(wordCount, Math.ceil(trimmed.length / 4));
}

function normalizeText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitIntoUnits(text) {
  // Split primarily on sentence boundaries or newlines, preserving readability
  const rawSegments = text.split(/(?<=[.!?])\s+|\n+/);
  const units = [];

  for (const seg of rawSegments) {
    const clean = seg.trim();
    if (!clean) continue;

    // If a single segment (e.g. a table or unpunctuated block) exceeds target size, split by words
    if (estimateTokenCount(clean) > TARGET_CHUNK_TOKENS) {
      const words = clean.split(/\s+/);
      let current = [];
      for (const word of words) {
        current.push(word);
        if (estimateTokenCount(current.join(' ')) >= Math.floor(TARGET_CHUNK_TOKENS * 0.8)) {
          units.push(current.join(' '));
          current = [];
        }
      }
      if (current.length > 0) {
        units.push(current.join(' '));
      }
    } else {
      units.push(clean);
    }
  }

  return units;
}

function buildOverlapTail(units, targetOverlapTokens) {
  const tail = [];
  let tokens = 0;

  for (let i = units.length - 1; i >= 0; i -= 1) {
    const unit = units[i];
    const unitTokens = estimateTokenCount(unit);
    if (tail.length > 0 && tokens + unitTokens > targetOverlapTokens) {
      break;
    }
    tail.unshift(unit);
    tokens += unitTokens;
    if (tokens >= targetOverlapTokens) {
      break;
    }
  }

  // If the single trailing unit itself was much larger than targetOverlapTokens, trim by words
  if (tail.length === 1 && estimateTokenCount(tail[0]) > targetOverlapTokens * 1.5) {
    const words = tail[0].split(/\s+/);
    const wordTail = [];
    let t = 0;
    for (let i = words.length - 1; i >= 0; i -= 1) {
      wordTail.unshift(words[i]);
      t = estimateTokenCount(wordTail.join(' '));
      if (t >= targetOverlapTokens) break;
    }
    return [wordTail.join(' ')];
  }

  return tail;
}

/**
 * Chunks extracted PDF pages into ~500-token chunks with ~80-token overlap.
 * Chunks never cross page boundaries so every chunk has an exact pageNumber citation.
 */
export function chunkPages(pages, options = {}) {
  const maxTokens = options.maxTokens ?? TARGET_CHUNK_TOKENS;
  const overlapTokens = options.overlapTokens ?? CHUNK_OVERLAP_TOKENS;

  const chunks = [];
  let chunkIndex = 0;

  for (const page of pages) {
    const cleaned = normalizeText(page.text || '');
    if (!cleaned) continue;

    const units = splitIntoUnits(cleaned);
    let currentUnits = [];

    for (const unit of units) {
      const candidateText = [...currentUnits, unit].join(' ');
      if (currentUnits.length > 0 && estimateTokenCount(candidateText) > maxTokens) {
        const chunkText = currentUnits.join(' ').trim();
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex,
          text: chunkText,
          tokenCount: estimateTokenCount(chunkText),
        });
        chunkIndex += 1;

        const overlap = overlapTokens > 0 ? buildOverlapTail(currentUnits, overlapTokens) : [];
        currentUnits = [...overlap, unit];

        // Guard against overlap + unit still exceeding maxTokens
        if (estimateTokenCount(currentUnits.join(' ')) > maxTokens) {
          currentUnits = [unit];
        }
      } else {
        currentUnits.push(unit);
      }
    }

    if (currentUnits.length > 0) {
      const chunkText = currentUnits.join(' ').trim();
      if (chunkText) {
        chunks.push({
          pageNumber: page.pageNumber,
          chunkIndex,
          text: chunkText,
          tokenCount: estimateTokenCount(chunkText),
        });
        chunkIndex += 1;
      }
    }
  }

  return chunks;
}
