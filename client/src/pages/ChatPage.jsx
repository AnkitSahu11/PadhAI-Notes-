import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, BookOpen, History, PanelRight, Send, Square } from 'lucide-react';
import { apiRequest, streamSseRequest } from '../lib/api';
import { useOutputFont } from '../hooks/useOutputFont';
import { Alert, Button, EmptyState, OutputFontControl, Skeleton } from '../components/ui';
import { ConversationSidebar } from '../components/chat/ConversationSidebar';
import { DocumentScopePicker } from '../components/chat/DocumentScopePicker';
import { MessageList } from '../components/chat/MessageList';
import { SourcesPanel } from '../components/chat/SourcesPanel';

const STARTER_PROMPTS = [
  'Summarize the key concepts covered in these notes.',
  'List the most important definitions with page references.',
  'Explain the main problem or theorem discussed in this material.',
];

export function ChatPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const docParam = searchParams.get('doc');

  const [documents, setDocuments] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConversation, setActiveConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);

  const [initialLoading, setInitialLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [creatingChat, setCreatingChat] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');

  const [activeSources, setActiveSources] = useState([]);
  const [selectedChunkId, setSelectedChunkId] = useState(null);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);

  const abortRef = useRef(null);
  const inputRef = useRef(null);
  const { family, size, proseClass, toggleFamily, toggleSize } = useOutputFont();

  const loadConversationMessages = useCallback(async (convId) => {
    setThreadLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/chat/conversations/${convId}`);
      setActiveConversation(data.conversation);
      setSelectedDocIds(data.conversation?.documentIds || []);
      const loadedMessages = data.messages || [];
      setMessages(loadedMessages);

      const lastWithSources = [...loadedMessages]
        .reverse()
        .find((m) => m.role === 'assistant' && m.sources?.length > 0);
      const nextSources = lastWithSources?.sources || [];
      setActiveSources(nextSources);
      setSelectedChunkId(nextSources[0]?.chunkId || null);
    } catch (err) {
      setError(err.message || 'Could not load conversation.');
    } finally {
      setThreadLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      apiRequest('/api/documents'),
      apiRequest('/api/chat/conversations'),
    ])
      .then(([docData, convData]) => {
        if (cancelled) return;
        const allDocs = docData.documents || [];
        setDocuments(allDocs);
        const convList = convData.conversations || [];
        setConversations(convList);

        if (docParam && allDocs.some((d) => d.id === docParam && d.status === 'ready')) {
          setSelectedDocIds([docParam]);
          setActiveConversation(null);
          setMessages([]);
          setSearchParams({}, { replace: true });
        } else if (convList.length > 0) {
          loadConversationMessages(convList[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || 'Could not load workspace.');
        }
      })
      .finally(() => {
        if (!cancelled) setInitialLoading(false);
      });

    return () => {
      cancelled = true;
      abortRef.current?.abort();
    };
  }, [docParam, loadConversationMessages, setSearchParams]);

  useEffect(() => {
    if (!mobileHistoryOpen && !mobileSourcesOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileHistoryOpen(false);
        setMobileSourcesOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileHistoryOpen, mobileSourcesOpen]);

  const readyDocs = documents.filter((d) => d.status === 'ready' && d.indexedEmbeddings);

  async function handleNewChat() {
    if (streaming || creatingChat) return;
    setError('');
    setCreatingChat(true);
    try {
      const data = await apiRequest('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ documentIds: selectedDocIds }),
      });
      const conv = data.conversation;
      setConversations((prev) => [conv, ...prev]);
      setActiveConversation(conv);
      setMessages([]);
      setActiveSources([]);
      setSelectedChunkId(null);
      setMobileHistoryOpen(false);
      inputRef.current?.focus();
    } catch (err) {
      setError(err.message || 'Could not create conversation.');
    } finally {
      setCreatingChat(false);
    }
  }

  async function handleRenameConversation(conv, title) {
    try {
      const data = await apiRequest(`/api/chat/conversations/${conv.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ title }),
      });
      setConversations((prev) =>
        prev.map((c) => (c.id === conv.id ? data.conversation : c))
      );
      if (activeConversation?.id === conv.id) {
        setActiveConversation(data.conversation);
      }
    } catch (err) {
      setError(err.message || 'Could not rename conversation.');
    }
  }

  async function handleDeleteConversation(conv) {
    if (streaming && activeConversation?.id === conv.id) {
      abortRef.current?.abort();
    }
    try {
      await apiRequest(`/api/chat/conversations/${conv.id}`, { method: 'DELETE' });
      const remaining = conversations.filter((c) => c.id !== conv.id);
      setConversations(remaining);

      if (activeConversation?.id === conv.id) {
        if (remaining.length > 0) {
          await loadConversationMessages(remaining[0].id);
        } else {
          setActiveConversation(null);
          setMessages([]);
          setActiveSources([]);
          setSelectedChunkId(null);
        }
      }
    } catch (err) {
      setError(err.message || 'Could not delete conversation.');
    }
  }

  async function updateScope(nextIds) {
    setSelectedDocIds(nextIds);
    if (!activeConversation) return;
    try {
      const data = await apiRequest(`/api/chat/conversations/${activeConversation.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ documentIds: nextIds }),
      });
      setActiveConversation(data.conversation);
      setConversations((prev) =>
        prev.map((c) => (c.id === data.conversation.id ? data.conversation : c))
      );
    } catch (err) {
      setError(err.message || 'Could not update document filter.');
    }
  }

  function toggleDocumentScope(docId) {
    const nextIds = selectedDocIds.includes(docId)
      ? selectedDocIds.filter((id) => id !== docId)
      : [...selectedDocIds, docId];
    updateScope(nextIds);
  }

  function handleCitationClick(source, messageSources) {
    setActiveSources(messageSources);
    setSelectedChunkId(source.chunkId);
    setMobileSourcesOpen(true);
  }

  function handleOpenSources(messageSources) {
    setActiveSources(messageSources);
    setSelectedChunkId(messageSources[0]?.chunkId || null);
    setMobileSourcesOpen(true);
  }

  function handleAskFollowUp(source) {
    const promptPrefix = `Explain more from ${source.filename} (p.${source.pageNumber}): `;
    setInput((prev) => (prev.trim() ? prev : promptPrefix));
    setMobileSourcesOpen(false);
    setTimeout(() => inputRef.current?.focus(), 60);
  }

  function handleStopStreaming() {
    abortRef.current?.abort();
  }

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || streaming || readyDocs.length === 0) return;

    setError('');
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let targetConversation = activeConversation;
    const tempUserId = `temp-user-${Date.now()}`;
    const tempAssistantId = `temp-assistant-${Date.now()}`;

    try {
      if (!targetConversation) {
        const created = await apiRequest('/api/chat/conversations', {
          method: 'POST',
          body: JSON.stringify({ documentIds: selectedDocIds }),
        });
        targetConversation = created.conversation;
        setActiveConversation(targetConversation);
        setConversations((prev) => [targetConversation, ...prev]);
      }

      setMessages((prev) => [
        ...prev,
        { id: tempUserId, role: 'user', content: trimmed, sources: [] },
        { id: tempAssistantId, role: 'assistant', content: '', sources: [], isStreaming: true },
      ]);

      await streamSseRequest(
        `/api/chat/conversations/${targetConversation.id}/messages`,
        { content: trimmed, documentIds: selectedDocIds },
        {
          signal: controller.signal,
          onUserMessage: ({ message, conversation }) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempUserId ? message : m))
            );
            if (conversation) {
              setActiveConversation(conversation);
              setConversations((prev) => [
                conversation,
                ...prev.filter((c) => c.id !== conversation.id),
              ]);
            }
          },
          onToken: (delta) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === tempAssistantId ? { ...m, content: m.content + delta } : m
              )
            );
          },
          onDone: ({ assistantMessage, conversation }) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? assistantMessage : m))
            );
            if (conversation) {
              setActiveConversation(conversation);
              setConversations((prev) => [
                conversation,
                ...prev.filter((c) => c.id !== conversation.id),
              ]);
            }
            const nextSources = assistantMessage?.sources || [];
            setActiveSources(nextSources);
            setSelectedChunkId(nextSources[0]?.chunkId || null);
          },
          onError: (streamErr) => {
            setError(streamErr.message || 'Streaming failed.');
            setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
          },
        }
      );
    } catch (err) {
      if (err?.name === 'AbortError') {
        setMessages((prev) =>
          prev
            .map((m) => (m.id === tempAssistantId ? { ...m, isStreaming: false } : m))
            .filter((m) => !(m.id === tempAssistantId && !m.content))
        );
      } else {
        setError(err.message || 'Could not send message.');
        setMessages((prev) =>
          prev.filter((m) => m.id !== tempUserId && m.id !== tempAssistantId)
        );
        setInput(trimmed);
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  }

  function handleSend(e) {
    e.preventDefault();
    submitQuestion(input);
  }

  return (
    <div className="flex h-[calc(100dvh-53px)] min-h-0 flex-col md:h-full md:flex-row">
      {/* Desktop left conversation sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border md:block">
        <ConversationSidebar
          conversations={conversations}
          activeId={activeConversation?.id}
          onSelect={(conv) => loadConversationMessages(conv.id)}
          onNewChat={handleNewChat}
          onRename={handleRenameConversation}
          onDelete={handleDeleteConversation}
          creating={creatingChat}
        />
      </aside>

      {/* Center messages column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-b border-border bg-paper px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileHistoryOpen(true)}
                aria-label="Open conversations"
                className="rounded border border-border bg-paper-card p-1.5 text-ink-secondary hover:text-ink md:hidden"
              >
                <History className="h-4 w-4" strokeWidth={1.6} />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-serif text-lg font-medium text-ink sm:text-xl">
                  {activeConversation ? activeConversation.title : 'Ask Notes'}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <OutputFontControl
                family={family}
                size={size}
                onToggleFamily={toggleFamily}
                onToggleSize={toggleSize}
              />

              <button
                type="button"
                onClick={() => setMobileSourcesOpen(true)}
                className="inline-flex items-center gap-1.5 rounded border border-border bg-paper-card px-2.5 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink lg:hidden"
              >
                <PanelRight className="h-3.5 w-3.5" strokeWidth={1.6} aria-hidden="true" />
                <span>Sources ({activeSources.length})</span>
              </button>
            </div>
          </div>

          {!initialLoading && readyDocs.length > 0 && (
            <div className="mt-2.5">
              <DocumentScopePicker
                documents={documents}
                selectedIds={selectedDocIds}
                onToggle={toggleDocumentScope}
                onClearAll={() => updateScope([])}
              />
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-5">
          {initialLoading || threadLoading ? (
            <div className="mx-auto max-w-2xl space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-28 w-full" />
            </div>
          ) : readyDocs.length === 0 ? (
            <div className="mx-auto max-w-xl">
              <EmptyState
                icon={BookOpen}
                title="No vector-indexed PDFs available yet"
                description="Upload a PDF in your Library (or click 'Index vectors' on an existing document) before starting a conversation."
                action={
                  <Link to="/library">
                    <Button size="sm">Go to Library</Button>
                  </Link>
                }
              />
            </div>
          ) : messages.length === 0 ? (
            <div className="mx-auto max-w-xl space-y-4 rounded-lg border border-dashed border-border-strong bg-paper-elevated/40 p-6">
              <div>
                <h2 className="font-serif text-lg font-medium text-ink">
                  Ask from your notes
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-muted">
                  Scope this chat to specific PDFs above or search across your entire library.
                  Click any citation chip to inspect the exact page excerpt on the right.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wide text-ink-muted">
                  Try a question
                </p>
                <div className="flex flex-col gap-2">
                  {STARTER_PROMPTS.map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => submitQuestion(promptText)}
                      className="flex items-center justify-between gap-2 rounded border border-border bg-paper-card px-3.5 py-2.5 text-left text-sm text-ink-secondary transition-colors duration-150 hover:border-accent hover:text-ink"
                    >
                      <span>{promptText}</span>
                      <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <MessageList
              messages={messages}
              streaming={streaming}
              selectedChunkId={selectedChunkId}
              onCitationClick={handleCitationClick}
              onOpenSources={handleOpenSources}
              proseClass={proseClass}
            />
          )}
        </div>

        {/* Input bar */}
        <div className="border-t border-border bg-paper px-4 py-3 sm:px-5">
          {error && (
            <Alert variant="error" className="mx-auto mb-2.5 max-w-2xl">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSend} className="mx-auto flex max-w-2xl items-end gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Ask a question about your notes
            </label>
            <textarea
              ref={inputRef}
              id="chat-input"
              rows={2}
              value={input}
              disabled={streaming || readyDocs.length === 0}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend(e);
                }
              }}
              placeholder={
                readyDocs.length === 0
                  ? 'Upload and index a PDF in Library first…'
                  : 'Ask a question from your notes… (Enter to send)'
              }
              className="min-h-[44px] flex-1 resize-none rounded border border-border bg-paper-card px-3 py-2 text-sm text-ink placeholder:text-ink-subtle focus:border-accent disabled:bg-paper-elevated"
            />
            {streaming ? (
              <Button
                type="button"
                variant="secondary"
                onClick={handleStopStreaming}
                className="h-[44px]"
              >
                <Square className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Stop</span>
              </Button>
            ) : (
              <Button
                type="submit"
                disabled={!input.trim() || readyDocs.length === 0}
                className="h-[44px]"
              >
                <Send className="h-4 w-4" strokeWidth={1.6} aria-hidden="true" />
                <span>Ask</span>
              </Button>
            )}
          </form>
        </div>
      </div>

      {/* Desktop right sources panel */}
      <aside className="hidden w-80 shrink-0 border-l border-border lg:block xl:w-96">
        <SourcesPanel
          sources={activeSources}
          selectedChunkId={selectedChunkId}
          onSelectSource={(src) => setSelectedChunkId(src.chunkId)}
          onAskFollowUp={handleAskFollowUp}
        />
      </aside>

      {/* Mobile conversation history drawer */}
      {mobileHistoryOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileHistoryOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 border-r border-border bg-paper">
            <ConversationSidebar
              conversations={conversations}
              activeId={activeConversation?.id}
              onSelect={(conv) => loadConversationMessages(conv.id)}
              onNewChat={handleNewChat}
              onRename={handleRenameConversation}
              onDelete={handleDeleteConversation}
              onCloseMobile={() => setMobileHistoryOpen(false)}
              creating={creatingChat}
            />
          </aside>
        </div>
      )}

      {/* Mobile sources drawer */}
      {mobileSourcesOpen && (
        <div className="fixed inset-0 z-50 flex justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-ink/30"
            onClick={() => setMobileSourcesOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-sm border-l border-border bg-paper">
            <SourcesPanel
              sources={activeSources}
              selectedChunkId={selectedChunkId}
              onSelectSource={(src) => setSelectedChunkId(src.chunkId)}
              onAskFollowUp={handleAskFollowUp}
              onCloseMobile={() => setMobileSourcesOpen(false)}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
