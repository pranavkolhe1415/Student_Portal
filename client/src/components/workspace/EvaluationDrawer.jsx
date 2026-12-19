import { useEffect, useState } from 'react';
import { Lock, Unlock, Download, FileText, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { AnimatedModal } from '../common/AnimatedModal';
import { StatusPill } from '../common/StatusPill';
import { api } from '../../services/api';
import { useToast } from '../../context/ToastContext';

const REASONS = ['Medical Problem', 'Academic Leave', 'Unexcused / Pending'];

export function EvaluationDrawer({ open, onClose, submission, onSaved }) {
  const { addToast } = useToast();
  const [marks, setMarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [nonSubmissionReason, setNonSubmissionReason] = useState('');
  const [nonSubmissionRemarks, setNonSubmissionRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (submission) {
      setMarks(submission.marks !== null && submission.marks !== undefined ? String(submission.marks) : '');
      setFeedback(submission.feedback || '');
      setNonSubmissionReason(submission.nonSubmissionReason || '');
      setNonSubmissionRemarks(submission.nonSubmissionRemarks || '');
    }
  }, [submission]);

  if (!submission) return null;

  const hasFiles = Array.isArray(submission.versions) && submission.versions.length > 0;
  const maxMarks = submission.task?.maxMarks || 100;
  const targetLabel = submission.group ? `${submission.group.name} (Group)` : submission.student?.name || 'Student';
  const isEvalLocked = Boolean(submission.evaluationLocked);

  // Strict Reason Lock: if no deliverables were submitted, marks stay locked until BOTH reason and remarks are provided
  const reasonUnlocked = hasFiles || (Boolean(nonSubmissionReason) && nonSubmissionRemarks.trim().length > 0);

  async function handleUnlock() {
    setSaving(true);
    try {
      const data = await api.patch(`/submissions/${submission._id}/unlock`, {});
      addToast('Evaluation unlocked. You can now modify reason, remarks, and marks.', 'info');
      onSaved(data.submission);
    } catch (err) {
      addToast(err?.message || 'Failed to unlock evaluation.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        marks: marks === '' ? null : Number(marks),
        feedback,
        nonSubmissionReason,
        nonSubmissionRemarks,
      };
      const data = await api.patch(`/submissions/${submission._id}/evaluate`, payload);
      addToast('Evaluation saved & locked.', 'success');
      onSaved(data.submission);
      onClose();
    } catch (err) {
      addToast(err?.message || 'Failed to save evaluation.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <AnimatedModal
      open={open}
      onClose={onClose}
      title={`Evaluate Deliverable — ${targetLabel}`}
      subtitle={`${submission.task?.title || ''} • Max Marks: ${maxMarks}`}
      footer={
        <>
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Close
          </button>
          {isEvalLocked ? (
            <button type="button" className="btn btn--primary" disabled={saving} onClick={handleUnlock}>
              <Unlock size={14} /> {saving ? 'Unlocking...' : 'Unlock & Modify'}
            </button>
          ) : (
            <button
              type="submit"
              form="eval-form"
              className="btn btn--primary"
              disabled={saving || !reasonUnlocked}
            >
              {saving ? 'Saving...' : 'Save Evaluation'}
            </button>
          )}
        </>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <StatusPill status={submission.status} />
          {isEvalLocked && (
            <span className="status-pill status-pill--emerald">
              <CheckCircle2 size={11} /> Evaluation Saved & Locked
            </span>
          )}
        </div>
        <span className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
          Deadline: {submission.task?.deadline ? new Date(submission.task.deadline).toLocaleDateString() : '—'}
        </span>
      </div>

      {isEvalLocked && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 10,
            background: 'var(--emerald-bg)',
            border: '1px solid var(--emerald-border)',
            color: 'var(--emerald-text)',
            fontSize: 12.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <span>This evaluation record is locked. Click <strong>Unlock & Modify</strong> to update reason, remarks, or marks.</span>
          <button type="button" className="btn btn--secondary btn--sm" disabled={saving} onClick={handleUnlock}>
            <Unlock size={13} /> Unlock & Modify
          </button>
        </div>
      )}

      {/* Deliverable Version History */}
      {hasFiles ? (
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
            Uploaded Version History ({submission.versions.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[...submission.versions].reverse().map((v) => (
              <div
                key={v.versionNumber}
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                  <strong>Version v{v.versionNumber}</strong>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {new Date(v.submittedAt).toLocaleString()}
                  </span>
                </div>
                {v.notes && <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 6 }}>{v.notes}</div>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(v.files || []).map((file, i) => (
                    <a
                      key={i}
                      href={file.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn--secondary btn--sm"
                    >
                      <FileText size={13} />
                      <span>{file.originalName}</span>
                      <Download size={12} />
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className={`reason-lock-box ${reasonUnlocked ? 'reason-lock-box--unlocked' : ''}`}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13.5 }}>
            {reasonUnlocked ? <Unlock size={16} /> : <Lock size={16} />}
            <span>
              {reasonUnlocked
                ? 'Reason Lock Satisfied — Adjusted Marks Unlocked'
                : 'Reason Lock Active — Marks Disabled'}
            </span>
          </div>
          <div style={{ fontSize: 12.5 }}>
            No deliverable files have been submitted. Select a <strong>Non-Submission Reason</strong> and log remarks
            to unlock the marks field.
          </div>

          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Non-Submission Reason *</label>
              <select
                className="select"
                disabled={isEvalLocked}
                value={nonSubmissionReason}
                onChange={(e) => setNonSubmissionReason(e.target.value)}
              >
                <option value="">-- Select Reason to Unlock --</option>
                {REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label className="form-label">Non-Submission Remarks *</label>
              <input
                className="input"
                disabled={isEvalLocked}
                placeholder="e.g. Verified medical leave note..."
                value={nonSubmissionRemarks}
                onChange={(e) => setNonSubmissionRemarks(e.target.value)}
              />
            </div>
          </div>
        </div>
      )}

      <form id="eval-form" onSubmit={handleSubmit} className="form-grid">
        <div className="form-field">
          <label className="form-label">
            <span>Marks (0 – {maxMarks})</span>
            {!reasonUnlocked && (
              <span style={{ color: 'var(--rose-text)', fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <ShieldAlert size={12} /> Locked
              </span>
            )}
          </label>
          <input
            type="number"
            min={0}
            max={maxMarks}
            step="0.5"
            className="input tabular-nums"
            disabled={isEvalLocked || !reasonUnlocked}
            placeholder={reasonUnlocked ? `Enter marks / ${maxMarks}` : 'Locked until reason logged'}
            value={marks}
            onChange={(e) => setMarks(e.target.value)}
          />
        </div>

        <div className="form-field form-field--full">
          <label className="form-label">Faculty Evaluation Feedback</label>
          <textarea
            className="textarea"
            disabled={isEvalLocked}
            placeholder="Structured review feedback, strengths, and improvement items..."
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
          />
        </div>
      </form>
    </AnimatedModal>
  );
}
