import { useEffect, useState } from 'react';
import { Lock, Unlock, Plus, CheckSquare, Square, Users, Check, X } from 'lucide-react';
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

  // Typed confirmation dialog ('done' to lock, 'edit' to unlock)
  const [confirmMode, setConfirmMode] = useState(null); // null | 'lock' | 'unlock'
  const [confirmInput, setConfirmInput] = useState('');

  useEffect(() => {
    if (meeting) {
      setSummary(meeting.mom?.summary || '');
    }
    setConfirmMode(null);
    setConfirmInput('');
  }, [meeting, open]);

  if (!meeting) return null;

  const organizerId = meeting.organizer?._id || meeting.organizer;
  const isHost = Boolean(organizerId && user?._id && organizerId === user._id);
  const isLocked = Boolean(meeting.mom?.momLocked);
  const canEdit = isHost && !isLocked;

  const attendees = Array.isArray(meeting?.attendees) ? meeting.attendees : [];
  const discussionPoints = Array.isArray(meeting?.mom?.discussionPoints) ? meeting.mom.discussionPoints : [];
  const actionItems = Array.isArray(meeting?.mom?.actionItems) ? meeting.mom.actionItems : [];
  const presentCount = attendees.filter((a) => (a?.attendanceStatus === 'Present' || a?.joined)).length;
  const totalCount = attendees.length;

  async function patchMom(payload, successMsg) {
    if (!canEdit) return;
    setBusy(true);
    try {
      const data = await api.patch(`/meetings/${meeting._id}/mom`, payload);
      onUpdated(data.meeting);
      if (successMsg) addToast(successMsg, 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to update MOM.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleAddPoint(e) {
    e.preventDefault();
    if (!pointText.trim() || !canEdit) return;
    await patchMom({ addDiscussionPoint: pointText }, 'Discussion point added.');
    setPointText('');
  }

  async function handleAddAction(e) {
    e.preventDefault();
    if (!actionTitle.trim() || !canEdit) return;
    await patchMom(
      { addActionItem: { title: actionTitle, ownerName: actionOwner || 'Team' } },
      'Action item added.'
    );
    setActionTitle('');
    setActionOwner('');
  }

  async function handleSetAttendance(userId, status) {
    if (!canEdit) return;
    await patchMom({ attendanceStatusMap: { [userId]: status } });
  }

  async function handleConfirmLockOrUnlock(e) {
    e.preventDefault();
    if (!isHost) return;
    const expected = confirmMode === 'lock' ? 'done' : 'edit';
    if (confirmInput.trim().toLowerCase() !== expected) {
      addToast(`Type "${expected}" to confirm.`, 'error');
      return;
    }

    setBusy(true);
    try {
      const endpoint =
        confirmMode === 'lock'
          ? `/meetings/${meeting._id}/mom/finalize`
          : `/meetings/${meeting._id}/mom/unlock`;
      const data = await api.post(endpoint, { confirmText: confirmInput.trim().toLowerCase() });
      onUpdated(data.meeting);
      addToast(
        confirmMode === 'lock'
          ? 'Official MOM finalized & locked! Attendees can now view it read-only.'
          : 'MOM unlocked for editing. Type "done" when ready to re-lock.',
        'success'
      );
      setConfirmMode(null);
      setConfirmInput('');
    } catch (err) {
      addToast(err?.message || 'Action failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const expectedWord = confirmMode === 'lock' ? 'done' : 'edit';
  const isConfirmReady = confirmInput.trim().toLowerCase() === expectedWord;

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      wide
      title={`${isHost ? 'Meeting MOM & Attendance' : 'Locked MOM (Read-Only)'} — ${meeting.title}`}
      subtitle={`${new Date(meeting.scheduledAt).toLocaleString()} • ${meeting.venueOrLink}`}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
          {canEdit && (
            <button
              type="button"
              className="btn btn--secondary"
              disabled={busy}
              onClick={() => patchMom({ summary }, 'MOM summary saved.')}
            >
              Save Summary
            </button>
          )}
          {isHost && !isLocked && (
            <button
              type="button"
              className="btn btn--rose"
              disabled={busy}
              onClick={() => {
                setConfirmMode('lock');
                setConfirmInput('');
              }}
            >
              <Lock size={14} /> Finalize & Lock MOM
            </button>
          )}
          {isHost && isLocked && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={busy}
              onClick={() => {
                setConfirmMode('unlock');
                setConfirmInput('');
              }}
            >
              <Unlock size={14} /> Unlock & Edit MOM
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <StatusPill
            status={isLocked ? 'Completed' : 'Active'}
            label={isLocked ? 'Finalized & Locked (Read-Only)' : 'Host Draft (Hidden from Attendees)'}
          />
          <span className="status-pill status-pill--indigo tabular-nums">
            <Users size={12} /> {presentCount} / {totalCount} Present
          </span>
        </div>
      </div>

      {isLocked && (
        <div className="ai-box" style={{ background: 'var(--emerald-bg)', borderColor: 'var(--emerald-border)' }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--emerald-text)', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Lock size={14} /> Official Archived Record
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--emerald-text)' }}>
            Finalized by {meeting.mom?.finalizedBy?.name || 'Organizer'} on{' '}
            {meeting.mom?.finalizedAt ? new Date(meeting.mom.finalizedAt).toLocaleString() : 'record close'}.
            {isHost ? ' Click "Unlock & Edit MOM" to make changes.' : ' Strictly read-only.'}
          </div>
        </div>
      )}

      {/* Typed Confirmation Box for Lock ("done") or Unlock ("edit") */}
      {isHost && confirmMode && (
        <form
          onSubmit={handleConfirmLockOrUnlock}
          style={{
            padding: 14,
            borderRadius: 12,
            background: confirmMode === 'lock' ? 'var(--rose-bg)' : 'var(--primary-soft)',
            border: `1px solid ${confirmMode === 'lock' ? 'var(--rose-border)' : 'var(--primary-border)'}`,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>
            {confirmMode === 'lock'
              ? 'Confirm Finalize & Lock MOM'
              : 'Confirm Unlock & Edit MOM'}
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
            {confirmMode === 'lock'
              ? 'Type "done" below to freeze editing and publish the read-only MOM to attendees.'
              : 'Type "edit" below to unlock this MOM for changes. You will need to type "done" again to re-lock.'}
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              className="input"
              autoFocus
              style={{ maxWidth: 220 }}
              placeholder={`Type "${expectedWord}"`}
              value={confirmInput}
              onChange={(e) => setConfirmInput(e.target.value)}
            />
            <button
              type="submit"
              disabled={!isConfirmReady || busy}
              className={`btn btn--sm ${confirmMode === 'lock' ? 'btn--rose' : 'btn--primary'}`}
            >
              {confirmMode === 'lock' ? 'Confirm Lock MOM' : 'Confirm Unlock MOM'}
            </button>
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => {
                setConfirmMode(null);
                setConfirmInput('');
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Host-Only Attendance Roll */}
      <div className="card" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
          Attendance Roll ({presentCount} Present of {totalCount})
          {!isHost && <span style={{ fontWeight: 400, color: 'var(--text-muted)', marginLeft: 6 }}>(Recorded by Host)</span>}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {attendees.map((att, idx) => {
            const uid = att?.user?._id ?? att?.user;
            if (!uid) return null;
            const status = att?.attendanceStatus || (att?.joined ? 'Present' : 'Pending');

            return (
              <div
                key={uid ?? idx}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border)',
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <span style={{ fontWeight: 600, fontSize: 13 }}>{att.user?.name || 'Attendee'}</span>
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginLeft: 8 }}>
                    {att.user?.rollNumber || att.user?.employeeId || att.user?.department || ''}
                  </span>
                </div>

                {canEdit ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetAttendance(uid, 'Present')}
                      className={`btn btn--sm ${status === 'Present' ? 'btn--emerald' : 'btn--secondary'}`}
                    >
                      <Check size={12} /> Present
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleSetAttendance(uid, 'Absent')}
                      className={`btn btn--sm ${status === 'Absent' ? 'btn--rose' : 'btn--secondary'}`}
                    >
                      <X size={12} /> Absent
                    </button>
                  </div>
                ) : (
                  <StatusPill
                    status={status === 'Present' ? 'Verified' : status === 'Absent' ? 'Rejected' : 'Pending'}
                    label={status}
                  />
                )}
              </div>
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
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No discussion points recorded.</span>
            ) : (
              discussionPoints.map((pt) => (
                <div key={pt._id} style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 13 }}>{pt.text}</div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>— {pt.authorName}</div>
                </div>
              ))
            )}
          </div>
          {canEdit && (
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
              <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No action items logged.</span>
            ) : (
              actionItems.map((item) => (
                <div
                  key={item._id}
                  onClick={() => canEdit && patchMom({ toggleActionItemId: item._id })}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    cursor: canEdit ? 'pointer' : 'default',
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
          {canEdit && (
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

      {/* Manual Summary */}
      <div className="form-field">
        <label className="form-label">
          <span>Meeting Summary & Decisions</span>
        </label>
        <textarea
          className="textarea"
          disabled={!canEdit}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder={canEdit ? 'Summarize key decisions, blockers, and next steps...' : 'No summary recorded.'}
        />
      </div>
    </AnimatedModal>
  );
}
