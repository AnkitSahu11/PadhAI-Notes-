import { useRef, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import { Alert, Button, Input } from '../ui';
import { formatBytes } from '../../lib/formatters';

const MAX_BYTES = 20 * 1024 * 1024;

function defaultTitle(filename) {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function UploadDropzone({ onUpload }) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadPercent, setUploadPercent] = useState(0);

  function selectFile(file) {
    setError('');
    if (!file) return;

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setError('Only PDF files (.pdf) are supported.');
      return;
    }

    if (file.size > MAX_BYTES) {
      setError('This file exceeds the 20 MB limit. Split the PDF into smaller chapters.');
      return;
    }

    if (file.size === 0) {
      setError('This PDF file is empty.');
      return;
    }

    setSelectedFile(file);
    setTitle(defaultTitle(file.name));
  }

  function clearSelection() {
    setSelectedFile(null);
    setTitle('');
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedFile || uploading) return;

    setError('');
    setUploading(true);
    setUploadPercent(0);

    try {
      await onUpload({
        file: selectedFile,
        title: title.trim() || defaultTitle(selectedFile.name),
        onProgress: setUploadPercent,
      });
      clearSelection();
    } catch (err) {
      setError(err.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
      setUploadPercent(0);
    }
  }

  return (
    <div className="rounded-lg border border-border bg-paper-card p-5">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label="Choose a PDF file to upload"
        onChange={(e) => selectFile(e.target.files?.[0])}
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            selectFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-start justify-between gap-4 rounded border border-dashed p-5 transition-colors duration-150 sm:flex-row sm:items-center ${
            dragActive
              ? 'border-accent bg-accent-soft/50'
              : 'border-border-strong bg-paper-elevated/40 hover:border-accent/60 hover:bg-paper-elevated/70'
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded border border-border bg-paper-card text-accent">
              <FileUp className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-medium text-ink">
                Drop a PDF here, or click to browse
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Text-based PDFs up to 20 MB · Page numbers are preserved for citations.
              </p>
            </div>
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              inputRef.current?.click();
            }}
          >
            Choose PDF
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded border border-border bg-paper-elevated px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{selectedFile.name}</p>
              <p className="font-mono text-xs text-ink-muted">
                {formatBytes(selectedFile.size)}
              </p>
            </div>
            {!uploading && (
              <button
                type="button"
                onClick={clearSelection}
                aria-label="Remove selected file"
                className="rounded p-1 text-ink-muted hover:bg-paper-hover hover:text-ink"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            )}
          </div>

          <Input
            label="Document title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={uploading}
            maxLength={160}
            placeholder="e.g. Operating Systems Unit 2"
          />

          {uploading && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="flex items-center justify-between text-xs text-ink-secondary">
                <span>Uploading PDF…</span>
                <span className="font-mono">{uploadPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-elevated">
                <div
                  className="h-full bg-accent transition-all duration-150"
                  style={{ width: `${uploadPercent}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={clearSelection}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={uploading}>
              Upload &amp; index
            </Button>
          </div>
        </form>
      )}

      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}
    </div>
  );
}
