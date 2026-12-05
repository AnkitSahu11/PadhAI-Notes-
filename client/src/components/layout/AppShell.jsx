import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  FileText,
  LogOut,
  Menu,
  MessageSquareText,
  NotebookPen,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/library', label: 'Library', icon: FileText },
  { to: '/chat', label: 'Ask Notes', icon: MessageSquareText },
  { to: '/study', label: 'Study Tools', icon: NotebookPen },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  async function handleLogout() {
    await logout();
    navigate('/login');
  }

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2 border-b border-border px-4 py-4">
          <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
          <span className="font-serif text-base font-semibold tracking-tight text-ink">
            PadhAI Notes
          </span>
        </div>

        <nav aria-label="Primary navigation" className="space-y-0.5 p-2.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-secondary hover:bg-paper-hover hover:text-ink'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="border-t border-border p-3">
        <div className="mb-2 px-2">
          <p className="truncate text-xs font-medium text-ink">{user?.name}</p>
          <p className="truncate text-xs text-ink-muted">{user?.email}</p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-xs font-medium text-ink-secondary transition-colors duration-150 hover:bg-paper-hover hover:text-ink"
        >
          <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-paper text-ink md:h-screen md:overflow-hidden">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 border-r border-border bg-paper-elevated md:block">
        <div className="h-full">{navContent}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 border-r border-border bg-paper-elevated">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-3.5 rounded p-1 text-ink-muted hover:bg-paper-hover hover:text-ink"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
            {navContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border bg-paper px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden="true" />
            <span className="font-serif text-base font-semibold text-ink">PadhAI Notes</span>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded border border-border bg-paper-card p-1.5 text-ink"
          >
            <Menu className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </header>

        <main className="flex min-h-0 flex-1 flex-col md:overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
