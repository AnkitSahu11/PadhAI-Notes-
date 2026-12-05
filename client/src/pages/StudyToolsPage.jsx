import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, NotebookPen } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useOutputFont } from '../hooks/useOutputFont';
import {
  Alert,
  Button,
  Card,
  EmptyState,
  Input,
  OutputFontControl,
  Skeleton,
} from '../components/ui';
import { StudyOutput } from '../components/study/StudyOutput';

export function StudyToolsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const docParam = searchParams.get('doc');

  const [documents, setDocuments] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);

  const [mode, setMode] = useState('notes'); // 'notes' | 'questions'
  const [documentId, setDocumentId] = useState('');
  const [topic, setTopic] = useState('');
  const [chapter, setChapter] = useState('');
  const [startPage, setStartPage] = useState('');
  const [endPage, setEndPage] = useState('');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const { family, size, proseClass, toggleFamily, toggleSize } = useOutputFont();

  const loadDocuments = useCallback(async () => {
    setDocsLoading(true);
    setError('');
    try {
      const data = await apiRequest('/api/documents');
      const ready = (data.documents || []).filter(
        (d) => d.status === 'ready' && d.indexedEmbeddings
      );
      setDocuments(ready);
      if (docParam && ready.some((d) => d.id === docParam)) {
        setDocumentId(docParam);
        setSearchParams({}, { replace: true });
      } else if (ready.length > 0) {
        setDocumentId((prev) => prev || ready[0].id);
      }
    } catch (err) {
      setError(err.message || 'Could not load documents.');
    } finally {
      setDocsLoading(false);
    }
  }, [docParam, setSearchParams]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const selectedDoc = documents.find((d) => d.id === documentId);

  async function handleGenerate(e) {
    e.preventDefault();
    if (!documentId || generating) return;

    setError('');
    setGenerating(true);

    try {
      if (mode === 'notes') {
        const data = await apiRequest('/api/study/short-notes', {
          method: 'POST',
          body: JSON.stringify({ documentId, topic: topic.trim() }),
        });
        setResult({ mode: 'notes', ...data });
      } else {
        const payload = {
          documentId,
          ...(chapter.trim() ? { chapter: chapter.trim() } : {}),
          ...(startPage ? { startPage: Number(startPage) } : {}),
          ...(endPage ? { endPage: Number(endPage) } : {}),
        };
        const data = await apiRequest('/api/study/practice-questions', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setResult({ mode: 'questions', ...data });
      }
    } catch (err) {
      setError(err.message || 'Could not generate study material.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <h1 className="font-serif text-2xl font-medium text-ink">Study Tools</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Create concise revision notes for a topic or 5 practice questions from a chapter,
            strictly from your chosen PDF.
          </p>
        </div>

        <OutputFontControl
          family={family}
          size={size}
          onToggleFamily={toggleFamily}
          onToggleSize={toggleSize}
        />
      </header>

      <div className="mt-6 space-y-6">
        {docsLoading ? (
          <Skeleton className="h-48 w-full" />
        ) : documents.length === 0 && error ? (
          <Alert variant="error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={loadDocuments}>
                Retry
              </Button>
            </div>
          </Alert>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No indexed PDFs available"
            description="Upload and index a PDF in Library before generating short notes or practice questions."
            action={
              <Link to="/library">
                <Button size="sm">Go to Library</Button>
              </Link>
            }
          />
        ) : (
          <Card>
            {/* Mode switcher */}
            <div
              role="tablist"
              aria-label="Study tool mode"
              className="inline-flex rounded border border-border bg-paper-elevated p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'notes'}
                onClick={() => {
                  setMode('notes');
                  setError('');
                }}
                className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  mode === 'notes'
                    ? 'bg-paper-card text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Short notes
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'questions'}
                onClick={() => {
                  setMode('questions');
                  setError('');
                }}
                className={`rounded-sm px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                  mode === 'questions'
                    ? 'bg-paper-card text-ink'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                5 Practice questions
              </button>
            </div>

            <form onSubmit={handleGenerate} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="study-doc" className="block text-sm font-medium text-ink">
                  Document
                </label>
                <select
                  id="study-doc"
                  value={documentId}
                  onChange={(e) => setDocumentId(e.target.value)}
                  className="h-10 w-full rounded border border-border bg-paper-card px-3 text-sm text-ink focus:border-accent"
                >
                  {documents.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title} ({doc.pageCount} pages)
                    </option>
                  ))}
                </select>
              </div>

              {mode === 'notes' ? (
                <Input
                  label="Topic"
                  required
                  minLength={2}
                  maxLength={200}
                  placeholder="e.g. Deadlock avoidance, Normalization, Bayes theorem"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                />
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                  <div className="sm:col-span-6">
                    <Input
                      label="Chapter or topic (optional)"
                      maxLength={200}
                      placeholder="e.g. Chapter 3 or Memory paging"
                      value={chapter}
                      onChange={(e) => setChapter(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      label="Start page"
                      type="number"
                      min={1}
                      max={selectedDoc?.pageCount || undefined}
                      placeholder="1"
                      value={startPage}
                      onChange={(e) => setStartPage(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Input
                      label="End page"
                      type="number"
                      min={1}
                      max={selectedDoc?.pageCount || undefined}
                      placeholder={selectedDoc ? String(selectedDoc.pageCount) : ''}
                      value={endPage}
                      onChange={(e) => setEndPage(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {error && <Alert variant="error">{error}</Alert>}

              <div className="flex justify-end">
                <Button type="submit" loading={generating}>
                  <NotebookPen className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                  <span>
                    {mode === 'notes' ? 'Generate short notes' : 'Make 5 practice questions'}
                  </span>
                </Button>
              </div>
            </form>
          </Card>
        )}

        {generating && (
          <Card className="space-y-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
          </Card>
        )}

        {!generating && result && (
          <StudyOutput
            key={`${result.mode}-${result.document?.id}-${result.topic || result.chapter}`}
            result={result}
            proseClass={proseClass}
          />
        )}
      </div>
    </div>
  );
}
