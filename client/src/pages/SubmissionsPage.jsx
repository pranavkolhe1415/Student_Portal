import { useCallback, useEffect, useState } from 'react';
import { UploadCloud, Award, Lock, Unlock, FileText, Download, AlertTriangle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { EvaluationDrawer } from '../components/workspace/EvaluationDrawer';
import { SubmissionModal } from '../components/workspace/SubmissionModal';

export function SubmissionsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [submissions, setSubmissions] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [groups, setGroups] = useState([]);
  const [stats, setStats] = useState({ totalCount: 0, submittedCount: 0, evaluatedCount: 0, pendingCount: 0, ratioPercent: 0 });
  const [taskFilter, setTaskFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  const [evalTarget, setEvalTarget] = useState(null);
  const [uploadTask, setUploadTask] = useState(null);

  const isStaffOrAdmin = ['Admin', 'Staff'].includes(user?.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (taskFilter !== 'All') params.set('taskId', taskFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);

      const [sRes, tRes, gRes] = await Promise.all([
        api.get(`/submissions?${params.toString()}`),
        api.get('/tasks'),
        api.get('/groups'),
      ]);
      setSubmissions(Array.isArray(sRes?.submissions) ? sRes.submissions : []);
      setStats(sRes?.stats ?? { totalCount: 0, submittedCount: 0, evaluatedCount: 0, pendingCount: 0, ratioPercent: 0 });
      setTasks((Array.isArray(tRes?.tasks) ? tRes.tasks : []).filter((t) => ['Active', 'Approved'].includes(t?.proposalStatus)));
      setGroups((Array.isArray(gRes?.groups) ? gRes.groups : []).filter((g) => g?.status === 'Verified'));
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [taskFilter, statusFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Classroom Deliverables & Evaluation</h2>
          <p className="page-header__desc">
            {isStaffOrAdmin
              ? 'Live submission ratios, versioned artifact downloads, and Reason-Locked strict grading.'
              : 'Upload versioned deliverables (v1, v2...) via drag-and-drop and view faculty evaluation feedback.'}
          </p>
        </div>
      </div>

      {/* Live Submission Ratio Tracker Banner */}
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14, marginBottom: 12 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--text-muted)' }}>
              Live Submission Ratio Tracker
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }} className="tabular-nums">
              {stats.submittedCount} / {stats.totalCount} Submitted{' '}
              <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--primary)' }}>({stats.ratioPercent}%)</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 18 }} className="tabular-nums">
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Evaluated</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--emerald-text)' }}>{stats.evaluatedCount}</div>
            </div>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Awaiting Upload</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--amber-text)' }}>{stats.pendingCount}</div>
            </div>
          </div>
        </div>
        <div className="progress">
          <div className="progress__bar" style={{ width: `${stats.ratioPercent}%` }} />
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="card__header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div className="tabs">
              {['All', 'Submitted', 'Evaluated', 'Pending', 'Non-Submitted'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`tab-btn ${statusFilter === tab ? 'tab-btn--active' : ''}`}
                  onClick={() => setStatusFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <select
              className="select"
              style={{ width: 280 }}
              value={taskFilter}
              onChange={(e) => setTaskFilter(e.target.value)}
            >
              <option value="All">All Active Problem Statements</option>
              {tasks.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Problem Statement</th>
                <th>Assignee</th>
                <th>Status & Reason</th>
                <th>Deliverables & Versions</th>
                <th>Marks</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>
                    <div className="skeleton-line" />
                  </td>
                </tr>
              ) : submissions.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 34, color: 'var(--text-muted)' }}>
                    No submission records match the selected filters.
                  </td>
                </tr>
              ) : (
                submissions.map((sub) => {
                  const latestVer = sub.versions?.length ? sub.versions[sub.versions.length - 1] : null;
                  const isPastDeadline = sub.task?.deadline && new Date() > new Date(sub.task.deadline);
                  const noFiles = !sub.versions || sub.versions.length === 0;

                  return (
                    <tr key={sub._id}>
                      <td style={{ maxWidth: 210 }}>
                        <div style={{ fontWeight: 700, lineHeight: 1.35 }}>{sub.task?.title || 'Task'}</div>
                        <div className="tabular-nums" style={{ fontSize: 12, color: isPastDeadline && noFiles ? 'var(--rose-text)' : 'var(--text-muted)' }}>
                          {sub.task?.mode} • Due {sub.task?.deadline ? new Date(sub.task.deadline).toLocaleDateString() : '—'}
                          {isPastDeadline && noFiles ? ' (Past Deadline)' : ''}
                        </div>
                      </td>

                      <td>
                        {sub.group ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{sub.group.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {sub.group.members?.length || 0} members
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div style={{ fontWeight: 600 }}>{sub.student?.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sub.student?.rollNumber}</div>
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <StatusPill status={sub.status} />
                          {sub.nonSubmissionReason && (
                            <StatusPill status={sub.nonSubmissionReason} label={`Reason: ${sub.nonSubmissionReason}`} />
                          )}
                        </div>
                      </td>

                      <td>
                        {latestVer ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)' }} className="tabular-nums">
                              v{latestVer.versionNumber} ({sub.versions.length} total)
                            </span>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                              {(latestVer.files || []).map((f, idx) => (
                                <a
                                  key={idx}
                                  href={f.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn btn--secondary btn--sm"
                                  style={{ maxWidth: 145, overflow: 'hidden' }}
                                  title={f.originalName}
                                >
                                  <FileText size={12} style={{ flexShrink: 0 }} />
                                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                    {f.originalName}
                                  </span>
                                  <Download size={11} style={{ flexShrink: 0 }} />
                                </a>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <AlertTriangle size={13} color="#e11d48" /> No files uploaded
                          </span>
                        )}
                      </td>

                      <td className="tabular-nums">
                        {sub.marks !== null && sub.marks !== undefined ? (
                          <div>
                            <strong>
                              {sub.marks} / {sub.task?.maxMarks || 100}
                            </strong>
                            {sub.feedback && (
                              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {sub.feedback}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>

                      <td style={{ textAlign: 'right' }}>
                        {isStaffOrAdmin ? (
                          <button type="button" className="btn btn--primary btn--sm" onClick={() => setEvalTarget(sub)}>
                            {sub.evaluationLocked ? (
                              <>
                                <Unlock size={13} />
                                <span>Unlock & Modify</span>
                              </>
                            ) : noFiles ? (
                              <>
                                <Lock size={13} />
                                <span>Reason-Lock</span>
                              </>
                            ) : (
                              <>
                                <Award size={13} />
                                <span>Evaluate</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => {
                              const resolved = tasks.find((t) => t?._id === sub?.task?._id) ?? sub?.task;
                              if (resolved) setUploadTask(resolved);
                            }}
                          >
                            <UploadCloud size={13} /> {latestVer ? 'New Version' : 'Upload'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <EvaluationDrawer
        open={Boolean(evalTarget)}
        onClose={() => setEvalTarget(null)}
        submission={evalTarget}
        onSaved={(updated) => {
          if (updated) {
            setEvalTarget(updated);
          }
          loadData();
        }}
      />

      <SubmissionModal
        open={Boolean(uploadTask)}
        onClose={() => setUploadTask(null)}
        task={uploadTask}
        groups={groups}
        onUploaded={() => loadData()}
      />
    </div>
  );
}
