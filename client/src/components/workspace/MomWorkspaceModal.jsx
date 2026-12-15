import { useEffect, useState } from 'react';
import { Lock, Sparkles, Plus, CheckSquare, Square, Users } from 'lucide-react';
import { AnimatedModal } from '../common/AnimatedModal';
import { StatusPill } from '../common/StatusPill';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export function MomWorkspaceModal({ open, onClose, meeting, onUpdated }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [pointText, setPointText] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [actionOwner, setActionOwner] = useState('');
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (meeting) {
      setSummary(meeting.mom?.summary || '');
    }
  }, [meeting]);

  if (!meeting) return null;

  const isLocked = Boolean(meeting.mom?.momLocked);
  const isStaffOrAdmin = ['Admin', 'Staff'].includes(user?.role);
  const attendees = Array.isArray(meeting?.attendees) ? meeting.attendees : [];
  const discussionPoints = Array.isArray(meeting?.mom?.discussionPoints) ? meeting.mom.discussionPoints : [];
  const actionItems = Array.isArray(meeting?.mom?.actionItems) ? meeting.mom.actionItems : [];
  const joinedCount = attendees.filter((a) => a?.joined).length;
  const totalCount = attendees.length;

  async function patchMom(payload, successMsg) {
    setBusy(true);
    try {
      const data = await api.patch(`/meetings/${meeting._id}/mom`, payload);
      onUpdated(data.meeting);
      if (successMsg) addToast(successMsg, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPoint(e) {
    e.preventDefault();
    if (!pointText.trim()) return;
    await patchMom({ addDiscussionPoint: pointText }, 'Discussion point added to shared MOM.');
    setPointText('');
  }

  async function handleAddAction(e) {
    e.preventDefault();
    if (!actionTitle.trim()) return;
    await patchMom(
      { addActionItem: { title: actionTitle, ownerName: actionOwner || 'Team' } },
      'Action item added.'
    );
    setActionTitle('');
    setActionOwner('');
  }

  async function handleToggleJoined(userId, currentJoined) {
    if (isLocked) return;
    await patchMom({ attendanceJoinedMap: { [userId]: !currentJoined } });
  }

  async function handleAiSummarize() {
    setBusy(true);
    try {
      const data = await api.post(`/meetings/${meeting._id}/mom/ai-summarize`, {});
      onUpdated(data.meeting);
      setSummary(data.meeting.mom?.summary || data.aiSummary || '');
      addToast(`AI MOM summary generated (${data.provider}).`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleFinalizeLock() {
    setBusy(true);
    try {
      const data = await api.post(`/meetings/${meeting._id}/mom/finalize`, {});
      onUpdated(data.meeting);
      addToast('Official MOM finalized & locked!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      wide
      title={`Collaborative MOM — ${meeting.title}`}
      subtitle={`${new Date(meeting.scheduledAt).toLocaleString()} • ${meeting.venueOrLink}`}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
          {!isLocked && (
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => patchMom({ summary }, 'MOM summary saved.')}
            >
              Save Summary
            </button>
          )}
          {isStaffOrAdmin && !isLocked && (
            <button type="button" className="btn btn--rose" disabled={busy} onClick={handleFinalizeLock}>
              <Lock size={14} /> Finalize & Lock MOM
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StatusPill status={isLocked ? 'Completed' : 'Active'} label={isLocked ? 'Finalized & Locked' : 'Collaborative Draft'} />
          <span className="status-pill status-pill--indigo tabular-nums">
            <Users size={12} /> {joinedCount} / {totalCount} Joined
          </span>
        </div>
        {!isLocked && (
          <button type="button" className="btn btn--secondary btn--sm" disabled={busy} onClick={handleAiSummarize}>
            <Sparkles size={14} color="#4f46e5" /> AI Summarize MOM
          </button>
        )}
      </div>

      {isLocked && (
        <div className="ai-box" style={{ background: 'var(--emerald-bg)', borderColor: 'var(--emerald-border)' }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--emerald-text)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Lock size={14} /> Official Archived Record
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--emerald-text)' }}>
            Finalized by {meeting.mom?.finalizedBy?.name || 'Faculty'} on{' '}
            {meeting.mom?.finalizedAt ? new Date(meeting.mom.finalizedAt).toLocaleString() : 'record close'}. Editing is frozen.
          </div>
        </div>
      )}

      {/* Attendance Tracker ("How many joined") */}
      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
          Attendance Roll ({joinedCount} of {totalCount} joined)
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {attendees.map((att, idx) => {
            const uid = att?.user?._id ?? att?.user;
            if (!uid) return null;
            return (
              <button
                key={uid ?? idx}
                type="button"
                disabled={isLocked || busy}
                onClick={() => handleToggleJoined(uid, att.joined)}
                className={`btn btn--sm ${att.joined ? 'btn--emerald' : 'btn--secondary'}`}
              >
                {att.joined ? <CheckSquare size={13} /> : <Square size={13} />}
                <span>{att.user?.name || 'Student'}</span>
                <span style={{ opacity: 0.8, fontSize: 11 }}>({att.rsvpStatus})</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid-2">
        {/* Discussion Points */}
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Discussion Points</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
            {discussionPoints.length === 0 ? (
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No discussion points recorded yet.</span>
            ) : (
              discussionPoints.map((pt) => (
                <div key={pt._id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13 }}>{pt.text}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>— {pt.authorName}</div>
                </div>
              ))
            )}
          </div>
          {!isLocked && (
            <form onSubmit={handleAddPoint} style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Log discussion point..."
                value={pointText}
                onChange={(e) => setPointText(e.target.value)}
              />
              <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>
                <Plus size={14} /> Add
              </button>
            </form>
          )}
        </div>

        {/* Action Items */}
        <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>Action Items</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
            {actionItems.length === 0 ? (
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No action items logged yet.</span>
            ) : (
              actionItems.map((item) => (
                <div
                  key={item._id}
                  onClick={() => !isLocked && patchMom({ toggleActionItemId: item._id })}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: isLocked ? 'default' : 'pointer',
                  }}
                >
                  {item.completed ? <CheckSquare size={15} color="#059669" /> : <Square size={15} color="#64748b" />}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, textDecoration: item.completed ? 'line-through' : 'none' }}>{item.title}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Owner: {item.ownerName}</div>
                  </div>
                </div>
              ))
            )}
          </div>
          {!isLocked && (
            <form onSubmit={handleAddAction} style={{ display: 'flex', gap: 6 }}>
              <input
                className="input"
                placeholder="Action item..."
                value={actionTitle}
                onChange={(e) => setActionTitle(e.target.value)}
              />
              <input
                className="input"
                style={{ maxWidth: 120 }}
                placeholder="Owner"
                value={actionOwner}
                onChange={(e) => setActionOwner(e.target.value)}
              />
              <button type="submit" className="btn btn--primary btn--sm" disabled={busy}>
                <Plus size={14} />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Executive Summary / AI Summary */}
      {meeting.mom?.aiSummary && (
        <div className="ai-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Sparkles size={14} /> Generated AI MOM Summary
            </span>
            {!isLocked && (
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => setSummary(meeting.mom.aiSummary)}
              >
                Use in Official Summary
              </button>
            )}
          </div>
          <div style={{ fontSize: 13, color: 'var(--text-main)' }}>{meeting.mom.aiSummary}</div>
        </div>
      )}

      <div className="form-field">
        <label className="form-label">
          <span>Meeting Summary & Decisions</span>
          {meeting.mom?.aiSummary && <span className="form-hint">AI Summary Available</span>}
        </label>
        <textarea
          className="textarea"
          disabled={isLocked}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="Summarize key decisions, blockers, and next steps..."
        />
      </div>
    </AnimatedModal>
  );
}
