import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Copy,
  Users,
  FileText,
  Download,
  CalendarClock,
  ClipboardList,
  BookOpen,
  Award,
  UploadCloud,
  Lock,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { SubmissionModal } from '../components/workspace/SubmissionModal';
import { EvaluationDrawer } from '../components/workspace/EvaluationDrawer';

export function GroupWorkspacePage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { addToast } = useToast();

  const [group, setGroup] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [tab, setTab] = useState('Dashboard');
  const [loading, setLoading] = useState(true);

  const [uploadTask, setUploadTask] = useState(null);
  const [evalTarget, setEvalTarget] = useState(null);

  const isStaff = user?.role === 'Staff';

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get(`/groups/${id}`);
      setGroup(data.group);
      setTasks(Array.isArray(data.tasks) ? data.tasks : []);
      setSubmissions(Array.isArray(data.submissions) ? data.submissions : []);
      setMeetings(Array.isArray(data.meetings) ? data.meetings : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load group workspace.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, addToast]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  if (loading) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <div className="skeleton-line" />
      </div>
    );
  }

  if (!group) {
    return (
      <div className="card" style={{ padding: 24 }}>
        <Link to="/groups" className="btn btn--secondary btn--sm">
          <ArrowLeft size={14} /> Back to Project Groups
        </Link>
      </div>
    );
  }

  // Collect all uploaded documentation files across group submissions
  const allDocs = [];
  submissions.forEach((sub) => {
    (sub.versions || []).forEach((v) => {
      (v.files || []).forEach((f) => {
        allDocs.push({
          ...f,
          taskTitle: sub.task?.title,
          version: v.versionNumber,
          submittedAt: v.submittedAt,
        });
      });
    });
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <Link to="/groups" className="btn btn--secondary btn--sm">
          <ArrowLeft size={14} /> All Project Groups
        </Link>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link to="/tasks" className="btn btn--secondary btn--sm">
            <ClipboardList size={13} /> Problem Statements
          </Link>
          <Link to="/meetings" className="btn btn--secondary btn--sm">
            <CalendarClock size={13} /> Meetings
          </Link>
        </div>
      </div>

      {/* Group Workspace Top Header (Screenshot 4 Style) */}
      <div
        className="card"
        style={{
          padding: 22,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          background: 'linear-gradient(135deg, #eef2ff 0%, #ffffff 60%)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
            <StatusPill status={group.status} />
            <span className="status-pill status-pill--indigo">{group.subject || 'Capstone Project'}</span>
            {group.groupCode && (
              <button
                type="button"
                className="btn btn--secondary btn--sm tabular-nums"
                onClick={() => {
                  navigator.clipboard?.writeText(group.groupCode);
                  addToast(`Copied group code "${group.groupCode}"`, 'info');
                }}
              >
                <span>{group.groupCode}</span>
                <Copy size={12} />
              </button>
            )}
          </div>
          <h2 style={{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em' }}>{group.name}</h2>
          {group.description && (
            <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', marginTop: 4 }}>{group.description}</p>
          )}
        </div>

        {/* Internal Guide Box */}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 12,
            background: '#ffffff',
            border: '1px solid var(--primary-border)',
            minWidth: 230,
          }}
        >
          <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
            Internal Guide
          </div>
          <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
            <BookOpen size={15} /> {group.mentor?.name || 'Unselected'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
            {group.mentor?.department || ''}
          </div>
        </div>
      </div>

      {/* Left Sidebar Panel + Main Workspace Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: '290px minmax(0, 1fr)', gap: 18, alignItems: 'start' }}>
        {/* Left Panel: Team Members, Documentation, Communication */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <Users size={15} color="#4f46e5" /> Team Members ({group.members?.length ?? 0})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(group.members || []).map((m) => (
                <div
                  key={m._id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{m.name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{m.rollNumber || m.batch}</div>
                  </div>
                  {group.leader?._id === m._id && (
                    <span className="status-pill status-pill--indigo" style={{ fontSize: 10 }}>
                      LEAD
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <FileText size={15} color="#059669" /> Documentation ({allDocs.length})
            </div>
            {allDocs.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No deliverable documents uploaded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {allDocs.map((doc, idx) => (
                  <a
                    key={idx}
                    href={doc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="file-chip"
                    title={`${doc.taskTitle} (v${doc.version})`}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>
                      v{doc.version}: {doc.originalName}
                    </span>
                    <Download size={12} style={{ flexShrink: 0 }} />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="card" style={{ padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <CalendarClock size={15} color="#7c3aed" /> Communication & Meetings ({meetings.length})
            </div>
            {meetings.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No group meetings scheduled.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {meetings.map((m) => (
                  <div key={m._id} style={{ fontSize: 12, padding: '6px 8px', borderRadius: 8, background: 'var(--bg-primary)' }}>
                    <strong>{m.title}</strong>
                    <div className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {new Date(m.scheduledAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Main Workspace Tabs */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="tabs">
            {['Dashboard', 'Problem Statements', 'Submissions & Grades'].map((t) => (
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

          {tab === 'Dashboard' && (
            <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>Project Group Summary</h3>
              <div className="grid-3">
                <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Problem Statements</div>
                  <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{tasks.length}</div>
                </div>
                <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Submissions</div>
                  <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
                    {submissions.filter((s) => (s.versions?.length ?? 0) > 0).length} / {submissions.length}
                  </div>
                </div>
                <div style={{ padding: 14, borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Meetings Scheduled</div>
                  <div className="tabular-nums" style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{meetings.length}</div>
                </div>
              </div>
              {group.staffRemarks && (
                <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', fontSize: 13 }}>
                  <strong>Internal Guide Remarks:</strong> {group.staffRemarks}
                </div>
              )}
            </div>
          )}

          {tab === 'Problem Statements' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {tasks.length === 0 ? (
                <div className="card" style={{ padding: 24, color: 'var(--text-muted)' }}>
                  No problem statements linked to this group yet. Visit <Link to="/tasks" style={{ color: 'var(--primary)', fontWeight: 600 }}>Problem Statements</Link> to assign or propose one.
                </div>
              ) : (
                tasks.map((t) => (
                  <div key={t._id} className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <StatusPill status={t.proposalStatus} />
                        <span className="status-pill status-pill--slate">{t.pathType}</span>
                      </div>
                      <span className="tabular-nums" style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                        Due {new Date(t.deadline).toLocaleDateString()} • {t.maxMarks} Marks
                      </span>
                    </div>
                    <h4 style={{ fontSize: 16, fontWeight: 700 }}>{t.title}</h4>
                    <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{t.description}</p>
                    {!isStaff && ['Active', 'Approved'].includes(t.proposalStatus) && (
                      <div>
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => setUploadTask(t)}>
                          <UploadCloud size={14} /> Upload Deliverable
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'Submissions & Grades' && (
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
              {submissions.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No submissions recorded for this group yet.</div>
              ) : (
                submissions.map((sub) => {
                  const noFiles = !sub.versions || sub.versions.length === 0;
                  return (
                    <div key={sub._id} style={{ padding: 14, borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{sub.task?.title || 'Task'}</div>
                        <div style={{ display: 'flex', gap: 8, marginTop: 4, alignItems: 'center' }}>
                          <StatusPill status={sub.status} />
                          <span className="tabular-nums" style={{ fontSize: 12.5 }}>
                            {sub.marks !== null && sub.marks !== undefined
                              ? `Score: ${sub.marks} / ${sub.task?.maxMarks || 100}`
                              : 'Not yet graded'}
                          </span>
                        </div>
                      </div>
                      {isStaff && (
                        <button type="button" className="btn btn--primary btn--sm" onClick={() => setEvalTarget(sub)}>
                          {noFiles ? <Lock size={13} /> : <Award size={13} />}
                          <span>{sub.evaluationLocked ? 'Unlock & Modify' : noFiles ? 'Reason-Lock' : 'Evaluate'}</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      <SubmissionModal
        open={Boolean(uploadTask)}
        onClose={() => setUploadTask(null)}
        task={uploadTask}
        groups={[group]}
        onUploaded={() => loadWorkspace()}
      />

      <EvaluationDrawer
        open={Boolean(evalTarget)}
        onClose={() => setEvalTarget(null)}
        submission={evalTarget}
        onSaved={(updated) => {
          if (updated) setEvalTarget(updated);
          loadWorkspace();
        }}
      />
    </div>
  );
}
