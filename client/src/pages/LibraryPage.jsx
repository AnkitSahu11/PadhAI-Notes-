import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Search } from 'lucide-react';
import { apiRequest, uploadWithProgress } from '../lib/api';
import { Alert, Badge, Button, EmptyState, Modal, Skeleton } from '../components/ui';
import { UploadDropzone } from '../components/library/UploadDropzone';
import { DocumentRow } from '../components/library/DocumentRow';

export function LibraryPage() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [docSearch, setDocSearch] = useState('');

  const [docToDelete, setDocToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [inspectDoc, setInspectDoc] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [chunkSearch, setChunkSearch] = useState('');
  const [chunksLoading, setChunksLoading] = useState(false);
  const [chunksError, setChunksError] = useState('');

  const fetchDocuments = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setError('');
    try {
      const data = await apiRequest('/api/documents');
      setDocuments(data.documents || []);
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Could not load your library.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // Poll while any document is still reading/indexing
  useEffect(() => {
    const hasProcessing = documents.some((d) => d.status === 'processing');
    if (!hasProcessing) return undefined;

    const timer = setInterval(() => {
      fetchDocuments({ silent: true });
    }, 1000);

    return () => clearInterval(timer);
  }, [documents, fetchDocuments]);

  async function handleUpload({ file, title, onProgress }) {
    const formData = new FormData();
    formData.append('file', file);
    if (title) formData.append('title', title);

    const data = await uploadWithProgress('/api/documents', formData, onProgress);
    if (data?.document) {
      setDocuments((prev) => [data.document, ...prev]);
    } else {
      await fetchDocuments({ silent: true });
    }
  }

  async function confirmDelete() {
    if (!docToDelete) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/documents/${docToDelete.id}`, { method: 'DELETE' });
      setDocuments((prev) => prev.filter((d) => d.id !== docToDelete.id));
      setDocToDelete(null);
    } catch (err) {
      setError(err.message || 'Could not delete document.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleReindex(doc) {
    setError('');
    try {
      const data = await apiRequest(`/api/documents/${doc.id}/reindex`, { method: 'POST' });
      if (data?.document) {
        setDocuments((prev) => prev.map((d) => (d.id === doc.id ? data.document : d)));
      }
    } catch (err) {
      setError(err.message || 'Could not start vector indexing.');
    }
  }

  async function handleInspectChunks(doc) {
    setInspectDoc(doc);
    setChunks([]);
    setChunkSearch('');
    setChunksError('');
    setChunksLoading(true);
    try {
      const data = await apiRequest(`/api/documents/${doc.id}/chunks`);
      setChunks(data.chunks || []);
    } catch (err) {
      setChunksError(err.message || 'Could not load document chunks.');
    } finally {
      setChunksLoading(false);
    }
  }

  const docQuery = docSearch.trim().toLowerCase();
  const filteredDocuments = docQuery
    ? documents.filter(
        (d) =>
          d.title.toLowerCase().includes(docQuery) ||
          d.filename.toLowerCase().includes(docQuery)
      )
    : documents;

  const chunkQuery = chunkSearch.trim().toLowerCase();
  const filteredChunks = chunkQuery
    ? chunks.filter(
        (c) =>
          c.text.toLowerCase().includes(chunkQuery) ||
          `p.${c.pageNumber}`.includes(chunkQuery) ||
          `page ${c.pageNumber}`.includes(chunkQuery) ||
          String(c.pageNumber) === chunkQuery
      )
    : chunks;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="border-b border-border pb-4">
        <h1 className="font-serif text-2xl font-medium text-ink">Library</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Upload lecture notes, syllabi, and textbook chapters. Pages are extracted and chunked for
          citations.
        </p>
      </header>

      <div className="mt-6 space-y-6">
        <UploadDropzone onUpload={handleUpload} />

        {error && (
          <Alert variant="error">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{error}</span>
              <Button variant="secondary" size="sm" onClick={() => fetchDocuments()}>
                Retry
              </Button>
            </div>
          </Alert>
        )}

        <section aria-label="Uploaded documents">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-base font-medium text-ink">
              Your documents ({documents.length})
            </h2>

            {documents.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-subtle"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Filter by title or filename…"
                  aria-label="Filter documents"
                  className="h-8 w-full rounded border border-border bg-paper-card pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent"
                />
              </div>
            )}
          </div>

          {loading ? (
            <div className="space-y-2 rounded-lg border border-border bg-paper-card p-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : documents.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No PDFs uploaded yet"
              description="Add your first lecture handout or textbook PDF above. Once indexed, you can inspect its page chunks, ask grounded questions, or build revision notes."
            />
          ) : filteredDocuments.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border-strong bg-paper-elevated/40 p-6 text-sm text-ink-muted">
              No documents match “{docSearch}”.
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-border bg-paper-card">
              {filteredDocuments.map((doc) => (
                <DocumentRow
                  key={doc.id}
                  doc={doc}
                  onDeleteClick={setDocToDelete}
                  onInspectChunks={handleInspectChunks}
                  onReindex={handleReindex}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Delete confirmation modal */}
      <Modal
        open={Boolean(docToDelete)}
        onClose={() => !deleting && setDocToDelete(null)}
        title="Delete document?"
        description={
          docToDelete
            ? `Remove "${docToDelete.title}" and all of its indexed chunks? Existing citations pointing to it will no longer have source text.`
            : ''
        }
      >
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => setDocToDelete(null)}
            disabled={deleting}
          >
            Cancel
          </Button>
          <Button variant="danger" loading={deleting} onClick={confirmDelete}>
            Delete document
          </Button>
        </div>
      </Modal>

      {/* Chunk inspector modal */}
      <Modal
        open={Boolean(inspectDoc)}
        onClose={() => setInspectDoc(null)}
        title={inspectDoc ? inspectDoc.title : 'Indexed chunks'}
        description={
          inspectDoc
            ? `${inspectDoc.pageCount} pages · ${inspectDoc.chunkCount} chunks (~500 tokens each, ~80 token overlap)`
            : ''
        }
      >
        {chunksError && <Alert variant="error">{chunksError}</Alert>}
        {chunksLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          <div className="space-y-3">
            {chunks.length > 0 && (
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-subtle"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={chunkSearch}
                  onChange={(e) => setChunkSearch(e.target.value)}
                  placeholder="Search chunks or page number (e.g. p.4)…"
                  aria-label="Filter chunks"
                  className="h-8 w-full rounded border border-border bg-paper pl-8 pr-3 text-xs text-ink placeholder:text-ink-subtle focus:border-accent"
                />
              </div>
            )}

            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {filteredChunks.length === 0 ? (
                <p className="py-4 text-xs text-ink-muted">No chunks match your filter.</p>
              ) : (
                filteredChunks.map((chunk) => (
                  <div
                    key={chunk.id}
                    className="rounded border border-border bg-paper p-3 text-xs"
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <Badge tone="accent" mono>
                        Page {chunk.pageNumber} · #{chunk.chunkIndex + 1}
                      </Badge>
                      <span className="font-mono text-[11px] text-ink-muted">
                        ~{chunk.tokenCount} tokens
                      </span>
                    </div>
                    <p className="whitespace-pre-line font-serif text-[13.5px] leading-relaxed text-ink-secondary">
                      {chunk.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
