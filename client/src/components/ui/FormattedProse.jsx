import { CitationChip } from '../chat/CitationChip';

const INLINE_TOKEN_REGEX =
  /(\[[^[\]]+?,\s*p\.\d+\]|\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/gi;

function matchCitation(token, sources) {
  const m = token.match(/^\[([^[\]]+?),\s*p\.(\d+)\]$/i);
  if (!m || !sources || sources.length === 0) return null;

  const citedName = m[1].trim().toLowerCase();
  const citedPage = Number(m[2]);

  return (
    sources.find(
      (s) =>
        s.pageNumber === citedPage &&
        (s.filename.toLowerCase() === citedName ||
          s.filename.toLowerCase().includes(citedName) ||
          s.title.toLowerCase() === citedName)
    ) || null
  );
}

function renderInline(text, sources, selectedChunkId, onCitationClick, keyPrefix) {
  const nodes = [];
  let lastIndex = 0;
  let match;
  INLINE_TOKEN_REGEX.lastIndex = 0;

  while ((match = INLINE_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('[')) {
      const matchedSource = matchCitation(token, sources);
      if (matchedSource) {
        nodes.push(
          <span key={key} className="mx-0.5 inline-block align-baseline">
            <CitationChip
              source={matchedSource}
              active={selectedChunkId === matchedSource.chunkId}
              onClick={(s) => onCitationClick?.(s, sources)}
            />
          </span>
        );
      } else {
        nodes.push(
          <span
            key={key}
            className="mx-0.5 inline-block rounded-sm border border-border bg-paper-elevated px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary"
          >
            {token}
          </span>
        );
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-ink">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded-sm border border-border bg-paper-elevated px-1.5 py-0.5 font-mono text-[0.85em] text-ink"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : text;
}

/**
 * Safely renders structured study notes and grounded AI answers with clean
 * headings, lists, inline code, emphasis, and clickable [file, p.X] citations.
 */
export function FormattedProse({
  content = '',
  sources = [],
  selectedChunkId = null,
  onCitationClick,
  className = 'font-serif text-[15px] leading-[1.72]',
}) {
  const lines = content.split(/\r?\n/);
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Markdown headings (# / ## / ###) or standalone bold heading line (**Heading**)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    const boldHeadingMatch = trimmed.match(/^\*\*([^*]{2,80})\*\*:?$/);

    if (headingMatch || boldHeadingMatch) {
      const headingText = headingMatch ? headingMatch[2] : boldHeadingMatch[1];
      blocks.push(
        <h3
          key={`h-${i}`}
          className="mt-4 first:mt-0 font-serif text-base font-semibold tracking-tight text-ink"
        >
          {renderInline(headingText, sources, selectedChunkId, onCitationClick, `h-${i}`)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Unordered list block (- or *)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${start}`} className="my-2.5 space-y-1.5 pl-4">
          {items.map((item, idx) => (
            <li key={idx} className="relative pl-2 text-ink-secondary">
              <span
                aria-hidden="true"
                className="absolute -left-2.5 top-[0.65em] h-1.5 w-1.5 rounded-full bg-accent/70"
              />
              {renderInline(item, sources, selectedChunkId, onCitationClick, `ul-${start}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list block (1. 2. ...)
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const start = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${start}`} className="my-2.5 space-y-1.5 pl-5 list-decimal marker:font-mono marker:text-xs marker:text-accent">
          {items.map((item, idx) => (
            <li key={idx} className="pl-1 text-ink-secondary">
              {renderInline(item, sources, selectedChunkId, onCitationClick, `ol-${start}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph block
    const paraLines = [];
    const start = i;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s+/.test(lines[i].trim()) &&
      !/^\*\*([^*]{2,80})\*\*:?$/.test(lines[i].trim()) &&
      !/^[-*•]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }

    blocks.push(
      <p key={`p-${start}`} className="my-2 first:mt-0 last:mb-0 text-ink-secondary">
        {renderInline(
          paraLines.join(' '),
          sources,
          selectedChunkId,
          onCitationClick,
          `p-${start}`
        )}
      </p>
    );
  }

  return <div className={`space-y-1 ${className}`}>{blocks}</div>;
}
