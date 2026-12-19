import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Send, Plus, Check, CheckCheck, MessageSquare, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { EmptyState } from '../components/common/EmptyState';

export function MessagesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const socketCtx = useSocket();
  const socket = socketCtx?.socket;
  const emitChatActive = socketCtx?.emitChatActive;
  const emitChatInactive = socketCtx?.emitChatInactive;
  const refreshUnreadMessages = socketCtx?.refreshUnreadMessages;

  const [threads, setThreads] = useState([]);
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [activeThread, setActiveThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [peerOnline, setPeerOnline] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [search, setSearch] = useState('');
  const [loadingThreads, setLoadingThreads] = useState(true);

  // Compose Email-Style Modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [staffList, setStaffList] = useState([]);
  const [composeForm, setComposeForm] = useState({ teacherId: '', subject: '', body: '' });

  const messagesEndRef = useRef(null);
  const isAdmin = user?.role === 'Admin';

  const loadThreads = useCallback(async () => {
    try {
      const data = await api.get('/messages/threads');
      setThreads(Array.isArray(data?.threads) ? data.threads : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load messages.', 'error');
    } finally {
      setLoadingThreads(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadThreads();
    if (isAdmin) {
      api
        .get('/auth/directory?role=Staff')
        .then((res) => setStaffList(Array.isArray(res?.users) ? res.users : []))
        .catch(() => {});
    }
  }, [loadThreads, isAdmin]);

  const openThread = useCallback(
    async (threadId) => {
      if (!threadId) return;
      setSelectedThreadId(threadId);
      try {
        const data = await api.get(`/messages/threads/${threadId}`);
        setActiveThread(data.thread);
        setMessages(Array.isArray(data.messages) ? data.messages : []);
        setPeerOnline(Boolean(data.thread?.peerOnline));
        setThreads((prev) =>
          prev.map((t) => (t._id === threadId ? { ...t, unreadCount: 0 } : t))
        );
        if (typeof emitChatActive === 'function') emitChatActive(threadId);
        if (typeof refreshUnreadMessages === 'function') refreshUnreadMessages();
      } catch (err) {
        addToast(err?.message || 'Failed to open thread.', 'error');
      }
    },
    [emitChatActive, refreshUnreadMessages, addToast]
  );

  // Emit chat:inactive on unmount, blur, or visibility hidden
  useEffect(() => {
    const handleVisibilityOrBlur = () => {
      if (document.hidden) {
        if (typeof emitChatInactive === 'function') emitChatInactive();
      } else if (selectedThreadId && typeof emitChatActive === 'function') {
        emitChatActive(selectedThreadId);
      }
    };
    const handleBlur = () => {
      if (typeof emitChatInactive === 'function') emitChatInactive();
    };
    const handleFocus = () => {
      if (selectedThreadId && typeof emitChatActive === 'function') {
        emitChatActive(selectedThreadId);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrBlur);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      if (typeof emitChatInactive === 'function') emitChatInactive();
    };
  }, [selectedThreadId, emitChatActive, emitChatInactive]);

  // Socket.IO live listeners (new messages, delivered ticks, read receipts, context-aware presence)
  useEffect(() => {
    if (!socket) return;

    const onNewMessage = ({ thread, message }) => {
      if (!thread || !message) return;
      setThreads((prev) => {
        const exists = prev.some((t) => t._id === thread._id);
        const isCurrent = selectedThreadId === thread._id;
        const isFromPeer = (message.sender?._id || message.sender) !== user?._id;
        const updatedThread = {
          ...thread,
          unreadCount: isCurrent ? 0 : isFromPeer ? (prev.find((t) => t._id === thread._id)?.unreadCount || 0) + 1 : 0,
        };
        const others = prev.filter((t) => t._id !== thread._id);
        return exists ? [updatedThread, ...others] : [updatedThread, ...prev];
      });

      if (selectedThreadId === thread._id) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
        if ((message.sender?._id || message.sender) !== user?._id && typeof emitChatActive === 'function') {
          emitChatActive(thread._id);
        }
      }
    };

    const onDelivered = ({ threadId, messageIds }) => {
      if (selectedThreadId !== threadId) return;
      setMessages((prev) =>
        prev.map((m) =>
          messageIds.includes(m._id) && m.status === 'sent' ? { ...m, status: 'delivered' } : m
        )
      );
    };

    const onRead = ({ threadId, messageIds, readAt }) => {
      if (selectedThreadId !== threadId) return;
      setMessages((prev) =>
        prev.map((m) =>
          !messageIds || messageIds.includes(m._id)
            ? { ...m, status: 'read', readAt }
            : m
        )
      );
    };

    const onPresenceUpdate = ({ threadId, userId: changedUserId, online }) => {
      if (changedUserId === user?._id) return;
      if (selectedThreadId === threadId) {
        setPeerOnline(Boolean(online));
      }
      setThreads((prev) =>
        prev.map((t) => (t._id === threadId ? { ...t, peerOnline: Boolean(online) } : t))
      );
    };

    const onPresenceState = ({ threadId, online }) => {
      if (selectedThreadId === threadId) {
        setPeerOnline(Boolean(online));
      }
    };

    socket.on('message:new', onNewMessage);
    socket.on('message:delivered', onDelivered);
    socket.on('message:read', onRead);
    socket.on('presence:update', onPresenceUpdate);
    socket.on('presence:state', onPresenceState);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('message:delivered', onDelivered);
      socket.off('message:read', onRead);
      socket.off('presence:update', onPresenceUpdate);
      socket.off('presence:state', onPresenceState);
    };
  }, [socket, selectedThreadId, user?._id, emitChatActive]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleComposeSubmit(e) {
    e.preventDefault();
    try {
      const payload = {
        subject: composeForm.subject,
        body: composeForm.body,
        ...(isAdmin ? { teacherId: composeForm.teacherId } : {}),
      };
      const data = await api.post('/messages/threads', payload);
      addToast('Message sent!', 'success');
      setComposeOpen(false);
      setComposeForm({ teacherId: '', subject: '', body: '' });
      await loadThreads();
      openThread(data.thread._id);
    } catch (err) {
      addToast(err?.message || 'Failed to send message.', 'error');
    }
  }

  async function handleSendReply(e) {
    e.preventDefault();
    if (!replyText.trim() || !selectedThreadId) return;
    const text = replyText.trim();
    setReplyText('');
    try {
      const data = await api.post(`/messages/threads/${selectedThreadId}/messages`, { body: text });
      setMessages((prev) => {
        if (prev.some((m) => m._id === data.message._id)) return prev;
        return [...prev, data.message];
      });
    } catch (err) {
      setReplyText(text);
      addToast(err?.message || 'Failed to send reply.', 'error');
    }
  }

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t?.subject?.toLowerCase().includes(q) ||
        t?.teacher?.name?.toLowerCase().includes(q) ||
        t?.admin?.name?.toLowerCase().includes(q)
    );
  }, [threads, search]);

  const peerUser = activeThread
    ? isAdmin
      ? activeThread.teacher
      : activeThread.admin
    : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Admin ↔ Staff Messages</h2>
          <p className="page-header__desc">
            Email-structured threads with real-time Socket.IO delivery, context-aware presence, and live read receipts.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              setComposeForm({ teacherId: staffList[0]?._id || '', subject: '', body: '' });
              setComposeOpen(true);
            }}
          >
            <Plus size={15} /> {isAdmin ? 'Compose to Staff' : 'Compose Message to Admin'}
          </button>
        </div>
      </div>

      <div
        className="card"
        style={{
          display: 'grid',
          gridTemplateColumns: '330px minmax(0, 1fr)',
          minHeight: 540,
          overflow: 'hidden',
        }}
      >
        {/* Left Thread List */}
        <div style={{ borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', background: 'var(--bg-primary)' }}>
          <div style={{ padding: 12, borderBottom: '1px solid var(--border)' }}>
            <div className="search-box" style={{ minWidth: 0 }}>
              <Search size={14} className="search-box__icon" />
              <input
                className="input"
                placeholder="Search subject or sender..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loadingThreads ? (
              <div style={{ padding: 16 }}>
                <div className="skeleton-line" />
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="empty-state" style={{ padding: 28 }}>
                <MessageSquare size={22} />
                <div style={{ fontSize: 13 }}>No message threads yet.</div>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const threadPeer = isAdmin ? t.teacher : t.admin;
                const isSelected = selectedThreadId === t._id;
                return (
                  <div
                    key={t._id}
                    onClick={() => openThread(t._id)}
                    style={{
                      padding: '13px 14px',
                      borderBottom: '1px solid var(--border)',
                      cursor: 'pointer',
                      background: isSelected ? 'var(--primary-soft)' : 'transparent',
                      borderLeft: isSelected ? '3px solid var(--primary)' : '3px solid transparent',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-main)' }}>
                        {threadPeer?.name || 'User'}
                      </span>
                      {t.unreadCount > 0 && (
                        <span
                          className="tabular-nums"
                          style={{
                            padding: '1px 7px',
                            borderRadius: 999,
                            background: 'var(--primary)',
                            color: '#fff',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          {t.unreadCount}
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 600, fontSize: 12.5, color: 'var(--primary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.subject}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {t.lastMessagePreview}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Active Conversation */}
        <div style={{ display: 'flex', flexDirection: 'column', minHeight: 540 }}>
          {!activeThread ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <EmptyState
                icon={MessageSquare}
                title="Select a conversation"
                description="Choose a thread from the left or compose a new email-style message."
              />
            </div>
          ) : (
            <>
              <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{activeThread.subject}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {peerUser?.name} ({peerUser?.department}) {peerUser?.employeeId ? `• ${peerUser.employeeId}` : ''}
                  </div>
                </div>
                <span className={`status-pill ${peerOnline ? 'status-pill--emerald' : 'status-pill--slate'}`}>
                  <span className="status-pill__dot" />
                  <span>{peerOnline ? 'Online' : 'Offline'}</span>
                </span>
              </div>

              <div style={{ flex: 1, padding: 18, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, background: '#fafbff' }}>
                {messages.map((m) => {
                  const isMine = (m.sender?._id || m.sender) === user?._id;
                  return (
                    <div
                      key={m._id}
                      style={{
                        alignSelf: isMine ? 'flex-end' : 'flex-start',
                        maxWidth: '72%',
                        padding: '10px 14px',
                        borderRadius: 12,
                        background: isMine ? '#4f46e5' : '#ffffff',
                        color: isMine ? '#ffffff' : 'var(--text-main)',
                        border: isMine ? 'none' : '1px solid var(--border)',
                        boxShadow: 'var(--shadow-xs)',
                      }}
                    >
                      <div style={{ fontSize: 13.5, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{m.body}</div>
                      <div
                        className="tabular-nums"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          gap: 6,
                          marginTop: 6,
                          fontSize: 11,
                          opacity: isMine ? 0.9 : 0.65,
                        }}
                      >
                        <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        {isMine && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              fontWeight: 700,
                              color: m.status === 'read' ? '#7dd3fc' : 'inherit',
                            }}
                          >
                            {m.status === 'sent' && <Check size={13} />}
                            {m.status === 'delivered' && <CheckCheck size={13} />}
                            {m.status === 'read' && (
                              <>
                                <CheckCheck size={13} color="#38bdf8" />
                                <span>{isAdmin ? 'Read' : 'Read by Admin'}</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              <form
                onSubmit={handleSendReply}
                style={{ padding: 14, borderTop: '1px solid var(--border)', display: 'flex', gap: 10, background: 'var(--surface)' }}
              >
                <input
                  className="input"
                  placeholder="Write a real-time reply..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                />
                <button type="submit" className="btn btn--primary" disabled={!replyText.trim()}>
                  <Send size={14} /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Compose Email-Style Message Modal */}
      <AnimatedModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title={isAdmin ? 'Compose Message to Staff' : 'Compose Message to Admin'}
        subtitle="Creates an email-subject thread with real-time Socket.IO chat & read receipts"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setComposeOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="compose-msg-form" className="btn btn--primary">
              <Send size={14} /> Send Message
            </button>
          </>
        }
      >
        <form id="compose-msg-form" onSubmit={handleComposeSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {isAdmin && (
            <div className="form-field">
              <label className="form-label">Select Teacher / Staff Recipient *</label>
              <select
                className="select"
                required
                value={composeForm.teacherId}
                onChange={(e) => setComposeForm({ ...composeForm, teacherId: e.target.value })}
              >
                <option value="">-- Select Staff Member --</option>
                {staffList.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.department})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="form-field">
            <label className="form-label">Subject *</label>
            <input
              className="input"
              required
              placeholder="e.g. Lab Schedule / Cohort Update"
              value={composeForm.subject}
              onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Message Body *</label>
            <textarea
              className="textarea"
              required
              placeholder="Write your message..."
              value={composeForm.body}
              onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
            />
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
