import { useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { Button } from '../ui';
import { formatShortDate } from '../../lib/formatters';

export function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  onCloseMobile,
  creating = false,
}) {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [draftTitle, setDraftTitle] = useState('');

  const query = search.trim().toLowerCase();
  const filtered = query
    ? conversations.filter((c) => c.title.toLowerCase().includes(query))
    : conversations;

  function startRename(conv) {
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  }

  async function commitRename(conv) {
    const trimmed = draftTitle.trim();
    setEditingId(null);
    if (!trimmed || trimmed === conv.title) return;
    await onRename?.(conv, trimmed);
  }

  return (
    <div className="flex h-full flex-col bg-paper-elevated/60">
      <div className="flex items-center justify-between border-b border-border px-3.5 py-3">
        <span className="font-serif text-sm font-medium text-ink">Conversations</span>
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant="secondary"
            onClick={onNewChat}
            loading={creating}
            className="h-7 px-2.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>New</span>
          </Button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close conversation list"
              className="rounded p-1 text-ink-muted hover:bg-paper-hover hover:text-ink md:hidden"
            >
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {conversations.length > 0 && (
        <div className="border-b border-border px-2.5 py-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-ink-subtle"
              strokeWidth={1.6}
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter chats…"
              aria-label="Filter conversations"
              className="h-7 w-full rounded border border-border bg-paper-card pl-8 pr-2 text-xs text-ink placeholder:text-ink-subtle focus:border-accent"
            />
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2">
        {conversations.length === 0 ? (
          <div className="px-2.5 py-6 text-xs leading-relaxed text-ink-muted">
            Your saved Q&amp;A threads will appear here.
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-2.5 py-6 text-xs text-ink-muted">
            No conversations match “{search}”.
          </div>
        ) : (
          <ul className="space-y-1">
            {filtered.map((conv) => {
              const isActive = conv.id === activeId;
              const isEditing = editingId === conv.id;

              return (
                <li
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded border px-2.5 py-2 transition-colors duration-150 ${
                    isActive
                      ? 'border-accent-border border-l-2 border-l-accent bg-paper-card text-ink'
                      : 'border-transparent text-ink-secondary hover:bg-paper-hover hover:text-ink'
                  }`}
                >
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename(conv);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        maxLength={160}
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        aria-label="Conversation title"
                        className="h-7 min-w-0 flex-1 rounded border border-accent bg-paper px-2 text-xs text-ink"
                      />
                      <button
                        type="submit"
                        aria-label="Save title"
                        className="rounded p-1 text-accent hover:bg-accent-soft"
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="rounded p-1 text-ink-muted hover:bg-paper-elevated"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(conv);
                          onCloseMobile?.();
                        }}
                        className="flex min-w-0 flex-1 items-start gap-2 text-left"
                      >
                        <MessageSquare
                          className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                            isActive ? 'text-accent' : 'text-ink-muted'
                          }`}
                          strokeWidth={1.6}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{conv.title}</p>
                          <p className="mt-0.5 text-[11px] text-ink-muted">
                            {formatShortDate(conv.lastMessageAt || conv.updatedAt)}
                          </p>
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center opacity-80 transition-opacity group-hover:opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                        {onRename && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startRename(conv);
                            }}
                            aria-label={`Rename conversation ${conv.title}`}
                            className="rounded p-1 text-ink-muted hover:bg-paper-elevated hover:text-ink"
                          >
                            <Pencil className="h-3 w-3" strokeWidth={1.6} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDelete(conv);
                          }}
                          aria-label={`Delete conversation ${conv.title}`}
                          className="rounded p-1 text-ink-muted hover:bg-paper-elevated hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
