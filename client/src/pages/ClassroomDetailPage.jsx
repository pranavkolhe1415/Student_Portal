import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Copy,
  Plus,
  Megaphone,
  ClipboardList,
  Users,
  FileText,
  Download,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { DragDropUpload } from '../components/common/DragDropUpload';

export function ClassroomDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [classroom, setClassroom] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [tab, setTab] = useState('Stream');
  const [loading, setLoading] = useState(true);

  // Announcement Modal (Staff)
  const [annOpen, setAnnOpen] = useState(false);
  const [annForm, setAnnForm] = useState({ title: '', body: '' });
  const [annFiles, setAnnFiles] = useState([]);

  // Create Assessment Modal (Staff)
  const [assOpen, setAssOpen] = useState(false);
  const [assForm, setAssForm] = useState({
    title: '',
    instructions: '',
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
    maxPoints: 100,
  });
  const [assFiles, setAssFiles] = useState([]);

  const isStaff = user?.role === 'Staff';

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(`/classrooms/${id}`);
      setClassroom(data.classroom);
      setAssessments(Array.isArray(data.assessments) ? data.assessments : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load classroom.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  async function handlePostAnnouncement(e) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', annForm.title);
      fd.append('body', annForm.body);
      annFiles.forEach((f) => fd.append('attachments', f));
      await api.postForm(`/classrooms/${id}/announcements`, fd);
      addToast('Study material / announcement posted!', 'success');
      setAnnOpen(false);
      setAnnForm({ title: '', body: '' });
      setAnnFiles([]);
      loadDetail();
    } catch (err) {
      addToast(err?.message || 'Failed to post announcement.', 'error');
    }
  }

  async function handleCreateAssessment(e) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', assForm.title);
      fd.append('instructions', assForm.instructions);
      fd.append('dueDate', assForm.dueDate);
      fd.append('maxPoints', String(assForm.maxPoints));
      assFiles.forEach((f) => fd.append('attachments', f));
      await api.postForm(`/classrooms/${id}/assessments`, fd);
      addToast('Assessment published to classroom!', 'success');
      setAssOpen(false);
      setAssForm({
        title: '',
        instructions: '',
        dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
        maxPoints: 100,
      });
      setAssFiles([]);
      loadDetail();
    } catch (err) {
      addToast(err?.message || 'Failed to create assessment.', 'error');
    }
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <div className="skeleton-line" />
      </div>
    );
  }

  if (!classroom) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <Link to="/classroom" className="btn btn--secondary btn--sm">
          <ArrowLeft size={14} /> Back to Classrooms
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <Link to="/classroom" className="btn btn--secondary btn--sm">
          <ArrowLeft size={14} /> Back to Classrooms
        </Link>
        {isStaff && (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => setAnnOpen(true)}>
              <Megaphone size={14} /> Post Material / Notice
            </button>
            <button type="button" className="btn btn--primary btn--sm" onClick={() => setAssOpen(true)}>
              <Plus size={14} /> Create Assessment
            </button>
          </div>
        )}
      </div>

      {/* Classroom Header Banner */}
      <div
        className="card"
        style={{
          padding: 24,
          background: 'linear-gradient(135deg, #1e1b4b 0%, #4f46e5 100%)',
          color: '#fff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12.5, opacity: 0.85, fontWeight: 600 }}>
            {classroom.section} • Instructor: {classroom.teacher?.name}
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{classroom.subjectName}</h2>
          {classroom.description && <p style={{ fontSize: 13.5, opacity: 0.9, marginTop: 6 }}>{classroom.description}</p>}
        </div>

        <div
          style={{
            padding: '10px 14px',
            borderRadius: 12,
            background: 'rgba(255,255,255,0.14)',
            border: '1px solid rgba(255,255,255,0.25)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontSize: 10.5, textTransform: 'uppercase', opacity: 0.8 }}>Joining Code</div>
            <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, letterSpacing: '0.1em' }}>
              {classroom.joiningCode}
            </div>
          </div>
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            onClick={() => {
              navigator.clipboard?.writeText(classroom.joiningCode);
              addToast(`Copied joining code "${classroom.joiningCode}"`, 'info');
            }}
          >
            <Copy size={13} /> Copy
          </button>
        </div>
      </div>

      <div className="tabs">
        {['Stream', 'Classwork & Assessments', 'People'].map((t) => (
          <button
            key={t}
            type="button"
            className={`tab-btn ${tab === t ? 'tab-btn--active' : ''}`}
            onClick={() => setTab(t)}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Stream' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {(classroom.announcements || []).length === 0 ? (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
              No announcements or study materials posted yet.
            </div>
          ) : (
            classroom.announcements.map((ann) => (
              <div key={ann._id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{ann.title}</div>
                  <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(ann.createdAt).toLocaleString()}
                  </span>
                </div>
                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{ann.body}</p>
                {(ann.attachments || []).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {ann.attachments.map((f, idx) => (
                      <a key={idx} href={f.url} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                        <FileText size={13} /> {f.originalName} <Download size={12} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'Classwork & Assessments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {assessments.length === 0 ? (
            <div className="card" style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
              No assessments posted in this classroom yet.
            </div>
          ) : (
            assessments.map((a) => (
              <div key={a._id} className="card card--interactive" style={{ padding: 18, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <ClipboardList size={15} color="#4f46e5" />
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{a.title}</span>
                    {!isStaff && (
                      <StatusPill
                        status={
                          a.computedStatus === 'Turned In'
                            ? 'Submitted'
                            : a.computedStatus === 'Graded'
                            ? 'Evaluated'
                            : a.computedStatus === 'Missing'
                            ? 'Overdue'
                            : 'Pending'
                        }
                        label={a.computedStatus}
                      />
                    )}
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Due {new Date(a.dueDate).toLocaleString()} • {a.maxPoints} pts
                    {isStaff && ` • ${a.turnedInCount ?? 0}/${a.totalEnrolled ?? 0} Turned In`}
                  </div>
                </div>
                <Link to={`/assessments/${a._id}`} className="btn btn--primary btn--sm">
                  <span>{isStaff ? 'Review & Grade' : 'Open Assignment'}</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'People' && (
        <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
              Teacher
            </div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>{classroom.teacher?.name}</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{classroom.teacher?.email}</div>
          </div>

          <div>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 10 }}>
              Enrolled Students ({classroom.enrolledStudents?.length ?? 0})
            </div>
            {(classroom.enrolledStudents || []).length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                No students enrolled yet. Share code <strong>{classroom.joiningCode}</strong> with your class.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
                {classroom.enrolledStudents.map((s) => (
                  <div key={s._id} style={{ padding: 10, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-primary)' }}>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{s.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {s.rollNumber} • {s.batch}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Post Announcement / Study Material Modal */}
      <AnimatedModal
        open={annOpen}
        onClose={() => setAnnOpen(false)}
        title="Post Study Material / Announcement"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setAnnOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="ann-form" className="btn btn--primary">
              Post to Stream
            </button>
          </>
        }
      >
        <form id="ann-form" onSubmit={handlePostAnnouncement} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Title *</label>
            <input className="input" required value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Content *</label>
            <textarea className="textarea" required value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} />
          </div>
          <DragDropUpload files={annFiles} setFiles={setAnnFiles} hint="Attach lecture PDFs, slides, or starter archives" />
        </form>
      </AnimatedModal>

      {/* Create Assessment Modal */}
      <AnimatedModal
        open={assOpen}
        onClose={() => setAssOpen(false)}
        wide
        title={`Create Assessment — ${classroom.subjectName}`}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setAssOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="ass-form" className="btn btn--primary">
              Publish Assessment
            </button>
          </>
        }
      >
        <form id="ass-form" onSubmit={handleCreateAssessment} className="form-grid">
          <div className="form-field form-field--full">
            <label className="form-label">Assessment Title *</label>
            <input className="input" required value={assForm.title} onChange={(e) => setAssForm({ ...assForm, title: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Due Date & Time *</label>
            <input type="datetime-local" className="input" required value={assForm.dueDate} onChange={(e) => setAssForm({ ...assForm, dueDate: e.target.value })} />
          </div>
          <div className="form-field">
            <label className="form-label">Max Points</label>
            <input type="number" className="input" min={1} max={1000} value={assForm.maxPoints} onChange={(e) => setAssForm({ ...assForm, maxPoints: e.target.value })} />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Instructions</label>
            <textarea className="textarea" value={assForm.instructions} onChange={(e) => setAssForm({ ...assForm, instructions: e.target.value })} />
          </div>
          <div className="form-field form-field--full">
            <DragDropUpload files={assFiles} setFiles={setAssFiles} hint="Attach assignment rubric, PDFs, or reference files" />
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
