import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Download,
  Plus,
  Send,
  CheckCircle2,
  MessageCircle,
  Lock,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';

export function AssessmentDetailPage() {
  const { assessmentId } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();
  const fileInputRef = useRef(null);

  const [assessment, setAssessment] = useState(null);
  const [mySubmission, setMySubmission] = useState(null);
  const [computedStatus, setComputedStatus] = useState('Assigned');
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [classCommentText, setClassCommentText] = useState('');
  const [privateCommentText, setPrivateCommentText] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [busy, setBusy] = useState(false);

  // Teacher grading map: { [submissionId]: { marks, feedback, privateReply } }
  const [gradeInputs, setGradeInputs] = useState({});

  const isStaff = user?.role === 'Staff';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(`/classrooms/assessments/${assessmentId}`);
      setAssessment(data.assessment);
      if (isStaff) {
        const subs = Array.isArray(data.submissions) ? data.submissions : [];
        setSubmissions(subs);
        const map = {};
        subs.forEach((s) => {
          map[s._id] = {
            marks: s.marks !== null && s.marks !== undefined ? String(s.marks) : '',
            feedback: s.feedback || '',
            privateReply: '',
          };
        });
        setGradeInputs(map);
      } else {
        setMySubmission(data.mySubmission);
        setComputedStatus(data.computedStatus || data.mySubmission?.status || 'Assigned');
      }
    } catch (err) {
      addToast(err?.message || 'Failed to load assessment.', 'error');
    } finally {
      setLoading(false);
    }
  }, [assessmentId, isStaff, addToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handlePostClassComment(e) {
    e.preventDefault();
    if (!classCommentText.trim()) return;
    try {
      const res = await api.post(`/classrooms/assessments/${assessmentId}/comments`, {
        text: classCommentText,
      });
      setAssessment((prev) => ({ ...prev, classComments: res.classComments }));
      setClassCommentText('');
    } catch (err) {
      addToast(err?.message || 'Failed to post comment.', 'error');
    }
  }

  async function handleAddFilesAndSubmit(action = 'turn-in') {
    setBusy(true);
    try {
      const fd = new FormData();
      selectedFiles.forEach((f) => fd.append('files', f));
      fd.append('action', action);
      const res = await api.postForm(`/classrooms/assessments/${assessmentId}/submit`, fd);
      setMySubmission(res.submission);
      setComputedStatus(res.computedStatus || res.submission?.status);
      setSelectedFiles([]);
      addToast(
        action === 'attach' ? 'File(s) attached to Your work.' : 'Work marked as done & submitted!',
        'success'
      );
    } catch (err) {
      addToast(err?.message || 'Submission failed.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentPrivateComment(e) {
    e.preventDefault();
    if (!privateCommentText.trim()) return;
    try {
      const res = await api.post(`/classrooms/assessments/${assessmentId}/private-comments`, {
        text: privateCommentText,
      });
      setMySubmission((prev) => ({ ...prev, privateComments: res.privateComments }));
      setPrivateCommentText('');
      addToast('Private comment sent to teacher.', 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to send private comment.', 'error');
    }
  }

  async function handleGradeStudent(sub) {
    const entry = gradeInputs[sub._id] || {};
    try {
      await api.patch(`/classrooms/submissions/${sub._id}/grade`, {
        marks: entry.marks,
        feedback: entry.feedback,
      });
      addToast(`Graded ${sub.student?.name}!`, 'success');
      loadDetail();
    } catch (err) {
      addToast(err?.message || 'Failed to save grade.', 'error');
    }
  }

  async function handleTeacherPrivateReply(sub) {
    const reply = gradeInputs[sub._id]?.privateReply;
    if (!reply?.trim()) return;
    try {
      await api.post(`/classrooms/assessments/${assessmentId}/private-comments`, {
        text: reply,
        studentId: sub.student?._id,
      });
      addToast('Private reply sent.', 'success');
      loadDetail();
    } catch (err) {
      addToast(err?.message || 'Failed to send reply.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <div className="skeleton-line" />
      </div>
    );
  }

  if (!assessment) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div>
        <Link
          to={isStaff ? `/classroom/${assessment.classroom?._id}` : '/todo'}
          className="btn btn--secondary btn--sm"
        >
          <ArrowLeft size={14} /> {isStaff ? 'Back to Classroom' : 'Back to To-Do'}
        </Link>
      </div>

      {/* Two-Column Google Classroom Assessment Detail Layout */}
      <div className="grid-asymmetric" style={{ alignItems: 'start' }}>
        {/* Left Column: Details, Reference Attachments, Class Comments */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }}>
                {assessment.classroom?.subjectName} ({assessment.classroom?.section})
              </div>
              <h2 style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{assessment.title}</h2>
              <div className="tabular-nums" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 12.5, color: 'var(--text-muted)', marginTop: 8 }}>
                <span>
                  {assessment.teacher?.name} • Posted {new Date(assessment.createdAt).toLocaleDateString()}
                </span>
                <span>
                  <strong>{assessment.maxPoints} points</strong> • Due {new Date(assessment.dueDate).toLocaleString()}
                </span>
              </div>
            </div>

            {assessment.instructions && (
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                {assessment.instructions}
              </p>
            )}

            {(assessment.attachments || []).length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {assessment.attachments.map((f, idx) => (
                  <a key={idx} href={f.url} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                    <FileText size={13} /> {f.originalName} <Download size={12} />
                  </a>
                ))}
              </div>
            )}
          </div>

          {/* Class Comments */}
          <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontWeight: 700, fontSize: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageCircle size={15} color="#4f46e5" /> Class comments ({assessment.classComments?.length ?? 0})
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(assessment.classComments || []).map((c) => (
                <div key={c._id} style={{ padding: '8px 12px', borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    {c.authorName} <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>({c.authorRole === 'Staff' ? 'Teacher' : 'Student'})</span>
                  </div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>{c.text}</div>
                </div>
              ))}
            </div>

            <form onSubmit={handlePostClassComment} style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                placeholder="Add class comment..."
                value={classCommentText}
                onChange={(e) => setClassCommentText(e.target.value)}
              />
              <button type="submit" className="btn btn--primary btn--sm">
                <Send size={13} />
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Student "Your work" Card OR Teacher Grading Roster */}
        {!isStaff ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ fontSize: 17, fontWeight: 700 }}>Your work</h3>
                <StatusPill
                  status={
                    computedStatus === 'Turned In'
                      ? 'Submitted'
                      : computedStatus === 'Graded'
                      ? 'Evaluated'
                      : computedStatus === 'Missing'
                      ? 'Overdue'
                      : 'Pending'
                  }
                  label={computedStatus}
                />
              </div>

              {mySubmission?.marks !== null && mySubmission?.marks !== undefined && (
                <div style={{ padding: '10px 12px', borderRadius: 10, background: 'var(--emerald-bg)', border: '1px solid var(--emerald-border)', color: 'var(--emerald-text)' }}>
                  <div className="tabular-nums" style={{ fontWeight: 700 }}>
                    Grade: {mySubmission.marks} / {assessment.maxPoints}
                  </div>
                  {mySubmission.feedback && <div style={{ fontSize: 12.5, marginTop: 3 }}>{mySubmission.feedback}</div>}
                </div>
              )}

              {/* Existing Submitted Files */}
              {(mySubmission?.files || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {mySubmission.files.map((f, idx) => (
                    <a key={idx} href={f.url} target="_blank" rel="noreferrer" className="file-chip">
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <FileText size={14} color="#4f46e5" /> {f.originalName}
                      </span>
                      <Download size={13} />
                    </a>
                  ))}
                </div>
              )}

              {/* Newly Staged Files */}
              {selectedFiles.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedFiles.map((f, idx) => (
                    <div key={idx} className="file-chip" style={{ borderColor: 'var(--primary-border)', background: 'var(--primary-soft)' }}>
                      <span style={{ fontWeight: 600 }}>{f.name} (ready to upload)</span>
                    </div>
                  ))}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                style={{ display: 'none' }}
                onChange={(e) => setSelectedFiles(Array.from(e.target.files || []))}
              />

              <button
                type="button"
                className="btn btn--secondary"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Plus size={15} /> Add or create
              </button>

              {selectedFiles.length > 0 && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  disabled={busy}
                  onClick={() => handleAddFilesAndSubmit('attach')}
                >
                  Save Attached File(s) Only
                </button>
              )}

              <button
                type="button"
                className="btn btn--primary"
                style={{ width: '100%' }}
                disabled={busy}
                onClick={() => handleAddFilesAndSubmit('turn-in')}
              >
                <CheckCircle2 size={15} />
                <span>
                  {busy
                    ? 'Submitting...'
                    : mySubmission?.status === 'Turned In'
                    ? 'Resubmit / Update Work'
                    : selectedFiles.length > 0
                    ? 'Turn in'
                    : 'Mark as done'}
                </span>
              </button>
            </div>

            {/* Private Comments */}
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={13} color="#4f46e5" /> Private comments (to {assessment.teacher?.name})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 180, overflowY: 'auto' }}>
                {(mySubmission?.privateComments || []).map((c) => (
                  <div key={c._id} style={{ padding: '7px 10px', borderRadius: 8, background: 'var(--bg-primary)', fontSize: 12.5 }}>
                    <strong>{c.authorName}:</strong> {c.text}
                  </div>
                ))}
              </div>
              <form onSubmit={handleStudentPrivateComment} style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="Add private comment..."
                  value={privateCommentText}
                  onChange={(e) => setPrivateCommentText(e.target.value)}
                />
                <button type="submit" className="btn btn--primary btn--sm">
                  <Send size={13} />
                </button>
              </form>
            </div>
          </div>
        ) : (
          /* Teacher Submissions & Grading Panel */
          <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>
              Student Work ({submissions.length})
            </h3>
            {submissions.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>No students enrolled yet.</div>
            ) : (
              submissions.map((sub) => {
                const entry = gradeInputs[sub._id] || { marks: '', feedback: '', privateReply: '' };
                return (
                  <div key={sub._id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-primary)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>{sub.student?.name}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{sub.student?.rollNumber}</div>
                      </div>
                      <StatusPill
                        status={
                          sub.computedStatus === 'Turned In'
                            ? 'Submitted'
                            : sub.computedStatus === 'Graded'
                            ? 'Evaluated'
                            : sub.computedStatus === 'Missing'
                            ? 'Overdue'
                            : 'Pending'
                        }
                        label={sub.computedStatus}
                      />
                    </div>

                    {(sub.files || []).length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {sub.files.map((f, idx) => (
                          <a key={idx} href={f.url} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                            <FileText size={12} /> {f.originalName} <Download size={11} />
                          </a>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <input
                        type="number"
                        min={0}
                        max={assessment.maxPoints}
                        className="input tabular-nums"
                        style={{ width: 95 }}
                        placeholder={`/${assessment.maxPoints}`}
                        value={entry.marks}
                        onChange={(e) =>
                          setGradeInputs((prev) => ({
                            ...prev,
                            [sub._id]: { ...entry, marks: e.target.value },
                          }))
                        }
                      />
                      <input
                        className="input"
                        placeholder="Feedback..."
                        value={entry.feedback}
                        onChange={(e) =>
                          setGradeInputs((prev) => ({
                            ...prev,
                            [sub._id]: { ...entry, feedback: e.target.value },
                          }))
                        }
                      />
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => handleGradeStudent(sub)}>
                        Grade
                      </button>
                    </div>

                    {(sub.privateComments || []).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {sub.privateComments.map((c) => (
                          <div key={c._id} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            <strong>{c.authorName}:</strong> {c.text}
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        placeholder="Private comment to student..."
                        value={entry.privateReply}
                        onChange={(e) =>
                          setGradeInputs((prev) => ({
                            ...prev,
                            [sub._id]: { ...entry, privateReply: e.target.value },
                          }))
                        }
                      />
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleTeacherPrivateReply(sub)}>
                        Reply
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
