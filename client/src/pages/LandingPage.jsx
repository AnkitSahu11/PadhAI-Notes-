import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Badge, Button } from '../components/ui';

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="mx-auto flex max-w-5xl items-center justify-between border-b border-border px-6 py-4">
        <Link to="/" className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-serif text-lg font-semibold tracking-tight">PadhAI Notes</span>
        </Link>

        <nav className="flex items-center gap-3">
          {user ? (
            <Link to="/library">
              <Button size="sm">Open library</Button>
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="px-2.5 py-1.5 text-sm font-medium text-ink-secondary hover:text-ink"
              >
                Log in
              </Link>
              <Link to="/signup">
                <Button size="sm">Create account</Button>
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-14 md:py-20">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          {/* Left column — editorial statement */}
          <div className="lg:col-span-7">
            <p className="text-xs font-medium uppercase tracking-wider text-ink-muted">
              Personal study notebook
            </p>
            <h1 className="mt-3 font-serif text-3xl font-medium leading-tight text-ink sm:text-4xl">
              Upload your notes. Ask anything. Every answer shows the page it came from.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-secondary">
              Keep your syllabus, lecture handouts, and textbook PDFs in one quiet workspace.
              Questions are answered strictly from your own documents—if something is missing from
              your pages, it tells you instead of guessing.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={user ? '/library' : '/signup'}>
                <Button size="lg">
                  <span>{user ? 'Go to library' : 'Start with your PDFs'}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </Button>
              </Link>
              {!user && (
                <Link to="/login">
                  <Button variant="secondary" size="lg">
                    Sign in
                  </Button>
                </Link>
              )}
            </div>

            <dl className="mt-12 divide-y divide-border border-t border-b border-border">
              <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-sm font-medium text-ink">Page-level citations</dt>
                <dd className="text-sm text-ink-muted sm:col-span-2">
                  Click any reference chip to read the exact paragraph and page number from your PDF.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-sm font-medium text-ink">No outside guessing</dt>
                <dd className="text-sm text-ink-muted sm:col-span-2">
                  Scope a conversation to one textbook or a whole unit. Answers stay inside your files.
                </dd>
              </div>
              <div className="grid grid-cols-1 gap-1 py-3.5 sm:grid-cols-3 sm:gap-4">
                <dt className="text-sm font-medium text-ink">Revision tools</dt>
                <dd className="text-sm text-ink-muted sm:col-span-2">
                  Turn a dense chapter into short revision notes or 5 practice questions in one click.
                </dd>
              </div>
            </dl>
          </div>

          {/* Right column — grounded specimen card */}
          <div className="lg:col-span-5">
            <div className="rounded-lg border border-border bg-paper-card p-5">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="font-mono text-xs text-ink-muted">Unit 3 notes.pdf · 42 pages</span>
                <Badge tone="accent">Indexed</Badge>
              </div>

              <div className="mt-4 space-y-4">
                <div className="rounded border border-border bg-paper-elevated px-3.5 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                    Question
                  </p>
                  <p className="mt-1 text-sm text-ink">
                    Why does B+ tree indexing keep all data pointers only in leaf nodes?
                  </p>
                </div>

                <div className="space-y-2.5 text-sm leading-relaxed text-ink-secondary">
                  <p>
                    Internal nodes store only routing keys and child pointers, which increases the
                    branching factor and reduces tree height. Leaf nodes are linked sequentially, so
                    range queries scan across leaves without revisiting parent nodes.
                  </p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <Badge tone="accent" mono>
                      Unit 3 notes.pdf, p.14
                    </Badge>
                    <Badge tone="neutral" mono>
                      Unit 3 notes.pdf, p.15
                    </Badge>
                  </div>
                </div>

                <div className="rounded border border-border bg-paper p-3">
                  <p className="font-mono text-[11px] text-ink-muted">
                    Source excerpt · Page 14
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                    “Because internal nodes omit record pointers, more keys fit per disk block. All
                    leaf nodes form a doubly linked list to support fast ordered range scans...”
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
