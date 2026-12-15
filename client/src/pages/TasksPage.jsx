import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Sparkles,
  FileText,
  Download,
  CheckCircle2,
  Edit3,
  XCircle,
  UploadCloud,
  ClipboardList,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { DragDropUpload } from '../components/common/DragDropUpload';
import { SubmissionModal } from '../components/workspace/SubmissionModal';
import { EmptyState } from '../components/common/EmptyState';

function toDateInput(value, fallbackDays = 14) {
  const d = value ? new Date(value) : new Date(Date.now() + fallbackDays * 86400000);
  if (Number.isNaN(d.getTime())) {
    return new Date(Date.now() + fallbackDays * 86400000).toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

export function TasksPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [pathTab, setPathTab] = useState('All');
  const [loading, setLoading] = useState(true);

  // Create / Propose Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [editingProposal, setEditingProposal] = useState(null);
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    domain: 'Software Engineering',
    objectives: '',
    mode: 'Group',
    assignedStaff: '',
    assignedStudents: [],
    assignedGroups: [],
    deadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    maxMarks: 100,
  });

  // Review Proposal Modal (Staff)
  const [reviewTask, setReviewTask] = useState(null);
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [reviewDeadline, setReviewDeadline] = useState('');
  const [reviewMaxMarks, setReviewMaxMarks] = useState(100);

  // Submit Deliverable Modal (Student)
  const [submitTask, setSubmitTask] = useState(null);

  const isStaffOrAdmin = ['Admin', 'Staff'].includes(user?.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, gRes, sRes, fRes] = await Promise.all([
        api.get('/tasks'),
        api.get('/groups'),
        api.get('/auth/directory?role=Student'),
        api.get('/auth/directory?role=Staff'),
      ]);
      setTasks(Array.isArray(tRes?.tasks) ? tRes.tasks : []);
      setGroups(Array.isArray(gRes?.groups) ? gRes.groups : []);
      setStudents(Array.isArray(sRes?.users) ? sRes.users : []);
      setStaffList(Array.isArray(fRes?.users) ? fRes.users : []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeStudents = Array.isArray(students) ? students : [];
  const safeStaffList = Array.isArray(staffList) ? staffList : [];
  const verifiedGroups = safeGroups.filter((g) => g?.status === 'Verified');

  const filteredTasks = safeTasks.filter((t) => {
    if (pathTab === 'All') return true;
    if (pathTab === 'Pending Review') return t?.proposalStatus === 'Pending Review';
    return t?.pathType === pathTab;
  });

  function openCreate() {
    setEditingProposal(null);
    setFiles([]);
    setForm({
      title: '',
      description: '',
      domain: 'Software Engineering',
      objectives: '',
      mode: 'Group',
      assignedStaff: user?.assignedMentor?._id || staffList[0]?._id || '',
      assignedStudents: [],
      assignedGroups: verifiedGroups[0] ? [verifiedGroups[0]._id] : [],
      deadline: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
      maxMarks: 100,
    });
    setCreateOpen(true);
  }

  function openEditProposal(task) {
    setEditingProposal(task);
    setFiles([]);
    setForm({
      title: task.title,
      description: task.description,
      domain: task.domain || 'Software Engineering',
      objectives: (task.objectives || []).join('\n'),
      mode: task.mode,
      assignedStaff: task.assignedStaff?._id || '',
      assignedStudents: (task.assignedStudents || []).map((s) => s._id),
      assignedGroups: (task.assignedGroups || []).map((g) => g._id),
      deadline: toDateInput(task?.deadline),
      maxMarks: task?.maxMarks ?? 100,
    });
    setCreateOpen(true);
  }

  async function handleSaveTask(e) {
    e.preventDefault();
    try {
      const fd = new FormData();
      fd.append('title', form.title);
      fd.append('description', form.description);
      fd.append('domain', form.domain);
      fd.append('objectives', JSON.stringify(form.objectives.split('\n').map((s) => s.trim()).filter(Boolean)));
      fd.append('mode', form.mode);
      fd.append('deadline', form.deadline);
      fd.append('maxMarks', String(form.maxMarks));
      if (form.assignedStaff) fd.append('assignedStaff', form.assignedStaff);
      fd.append('assignedStudents', JSON.stringify(form.assignedStudents));
      fd.append('assignedGroups', JSON.stringify(form.assignedGroups));
      files.forEach((f) => fd.append('attachments', f));

      if (editingProposal) {
        await api.putForm(`/tasks/${editingProposal._id}`, fd);
        addToast('Proposal updated & resubmitted for review.', 'success');
      } else {
        await api.postForm('/tasks', fd);
        addToast(
          isStaffOrAdmin ? 'Problem statement assigned!' : 'Problem statement proposal submitted for faculty review!',
          'success'
        );
      }
      setCreateOpen(false);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleReviewDecision(action) {
    if (!reviewTask) return;
    try {
      await api.patch(`/tasks/${reviewTask._id}/review`, {
        action,
        reviewFeedback,
        deadline: reviewDeadline || undefined,
        maxMarks: reviewMaxMarks,
      });
      addToast(`Proposal ${action === 'approve' ? 'approved' : action === 'request-edits' ? 'sent back for edits' : 'rejected'}.`, 'success');
      setReviewTask(null);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleAnalyzeAI(taskId) {
    try {
      const res = await api.post(`/tasks/${taskId}/analyze`, {});
      setTasks((prev) => prev.map((t) => (t._id === taskId ? res.task : t)));
      addToast(`AI analysis completed (${res.analysis.provider}).`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  function toggleId(field, id) {
    const arr = form[field];
    setForm({
      ...form,
      [field]: arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id],
    });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Problem Statements & Proposals</h2>
          <p className="page-header__desc">
            {isStaffOrAdmin
              ? 'Path 1: Assign structured problem statements with reference files. Path 2: Review student-proposed capstone tracks.'
              : 'View assigned problem statements, download reference resources, or propose your own capstone track.'}
          </p>
        </div>
        <div className="page-header__actions">
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <Plus size={15} />
            {isStaffOrAdmin ? 'Assign Problem Statement' : 'Propose Problem Statement'}
          </button>
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          {['All', 'Staff-Assigned', 'Student-Proposed', 'Pending Review'].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${pathTab === tab ? 'tab-btn--active' : ''}`}
              onClick={() => setPathTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={ClipboardList}
            title="No problem statements in this view"
            description="Create a new assignment or propose a student project topic to get started."
          />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {filteredTasks.map((task) => {
            const isActiveTask = ['Active', 'Approved'].includes(task.proposalStatus);
            const canStudentEdit =
              user?.role === 'Student' &&
              task.pathType === 'Student-Proposed' &&
              ['Pending Review', 'Needs Revision'].includes(task.proposalStatus);

            return (
              <div key={task._id} className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <StatusPill status={task.proposalStatus} />
                      <span className="status-pill status-pill--slate">{task.pathType}</span>
                      <span className="status-pill status-pill--indigo">{task.mode} Mode</span>
                      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{task.domain}</span>
                    </div>
                    <h3 style={{ fontSize: 17, fontWeight: 700 }}>{task.title}</h3>
                  </div>

                  <div style={{ textAlign: 'right' }} className="tabular-nums">
                    <div style={{ fontSize: 13, fontWeight: 700 }}>Max {task.maxMarks} Marks</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Due: {new Date(task.deadline).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <p style={{ fontSize: 13.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{task.description}</p>

                {(task.objectives || []).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {task.objectives.map((obj, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: 12,
                          padding: '4px 10px',
                          borderRadius: 8,
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border)',
                        }}
                      >
                        • {obj}
                      </span>
                    ))}
                  </div>
                )}

                {(task.attachments || []).length > 0 && (
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>Reference Files:</span>
                    {task.attachments.map((file, i) => (
                      <a key={i} href={file.url} target="_blank" rel="noreferrer" className="btn btn--secondary btn--sm">
                        <FileText size={13} /> {file.originalName} <Download size={12} />
                      </a>
                    ))}
                  </div>
                )}

                {task.reviewFeedback && (
                  <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--amber-bg)', border: '1px solid var(--amber-border)', fontSize: 13, color: 'var(--amber-text)' }}>
                    <strong>Faculty Review Feedback:</strong> {task.reviewFeedback}
                  </div>
                )}

                {task.aiAnalysis?.summary && (
                  <div className="ai-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontWeight: 700, fontSize: 12.5, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Sparkles size={14} /> AI Problem Analysis ({task.aiAnalysis.complexity} Complexity)
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{task.aiAnalysis.provider}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-main)' }}>{task.aiAnalysis.summary}</div>
                    {task.aiAnalysis.keyMilestones?.length > 0 && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        <strong>Milestones:</strong> {task.aiAnalysis.keyMilestones.join(' → ')}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Created by <strong>{task.createdBy?.name}</strong>
                    {task.mode === 'Group' && task.assignedGroups?.length > 0 && (
                      <span> • Assigned Groups: {task.assignedGroups.map((g) => g.name).join(', ')}</span>
                    )}
                    {task.mode === 'Independent' && task.assignedStudents?.length > 0 && (
                      <span> • Assigned to {task.assignedStudents.length} student(s)</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleAnalyzeAI(task._id)}>
                      <Sparkles size={13} color="#4f46e5" /> AI Analyze
                    </button>

                    {isStaffOrAdmin && task.pathType === 'Student-Proposed' && ['Pending Review', 'Needs Revision'].includes(task.proposalStatus) && (
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => {
                          setReviewTask(task);
                          setReviewFeedback(task.reviewFeedback || '');
                          setReviewDeadline(toDateInput(task?.deadline));
                          setReviewMaxMarks(task?.maxMarks ?? 100);
                        }}
                      >
                        Review Proposal
                      </button>
                    )}

                    {canStudentEdit && (
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => openEditProposal(task)}>
                        <Edit3 size={13} /> Revise & Resubmit
                      </button>
                    )}

                    {user?.role === 'Student' && isActiveTask && (
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => setSubmitTask(task)}>
                        <UploadCloud size={14} /> Upload Deliverable
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Propose Modal */}
      <AnimatedModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        wide
        title={
          editingProposal
            ? 'Revise Problem Statement Proposal'
            : isStaffOrAdmin
            ? 'Assign New Problem Statement (Path 1)'
            : 'Propose Custom Problem Statement (Path 2)'
        }
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="task-create-form" className="btn btn--primary">
              {editingProposal ? 'Resubmit Proposal' : isStaffOrAdmin ? 'Publish & Assign' : 'Submit Proposal'}
            </button>
          </>
        }
      >
        <form id="task-create-form" onSubmit={handleSaveTask} className="form-grid">
          <div className="form-field form-field--full">
            <label className="form-label">Problem Statement Title *</label>
            <input
              className="input"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Zero-Knowledge Academic Credential Verifier"
            />
          </div>

          <div className="form-field">
            <label className="form-label">Domain</label>
            <input
              className="input"
              value={form.domain}
              onChange={(e) => setForm({ ...form, domain: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Execution Mode</label>
            <select className="select" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              <option value="Group">Group Mode</option>
              <option value="Independent">Independent Mode</option>
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Target Deadline *</label>
            <input
              type="date"
              className="input"
              required
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
            />
          </div>

          {isStaffOrAdmin ? (
            <div className="form-field">
              <label className="form-label">Maximum Marks</label>
              <input
                type="number"
                className="input"
                min={1}
                max={1000}
                value={form.maxMarks}
                onChange={(e) => setForm({ ...form, maxMarks: e.target.value })}
              />
            </div>
          ) : (
            <div className="form-field">
              <label className="form-label">Reviewing Faculty Mentor</label>
              <select
                className="select"
                value={form.assignedStaff}
                onChange={(e) => setForm({ ...form, assignedStaff: e.target.value })}
              >
                <option value="">Auto-route to Department Staff</option>
                {safeStaffList.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.department})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="form-field form-field--full">
            <label className="form-label">Problem Statement Description *</label>
            <textarea
              className="textarea"
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Detail the scope, constraints, and expected deliverables..."
            />
          </div>

          <div className="form-field form-field--full">
            <label className="form-label">Key Objectives (one per line)</label>
            <textarea
              className="textarea"
              value={form.objectives}
              onChange={(e) => setForm({ ...form, objectives: e.target.value })}
              placeholder="Deliver C4 architecture diagram&#10;Implement unit & integration test suite"
            />
          </div>

          {isStaffOrAdmin && !editingProposal && form.mode === 'Group' && (
            <div className="form-field form-field--full">
              <label className="form-label">Assign to Verified Groups ({form.assignedGroups.length} selected)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {verifiedGroups.map((g) => (
                  <button
                    key={g._id}
                    type="button"
                    className={`btn btn--sm ${form.assignedGroups.includes(g._id) ? 'btn--primary' : 'btn--secondary'}`}
                    onClick={() => toggleId('assignedGroups', g._id)}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {isStaffOrAdmin && !editingProposal && form.mode === 'Independent' && (
            <div className="form-field form-field--full">
              <label className="form-label">Assign to Students ({form.assignedStudents.length} selected)</label>
              <div style={{ maxHeight: 130, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {safeStudents.map((s) => (
                  <button
                    key={s._id}
                    type="button"
                    className={`btn btn--sm ${form.assignedStudents.includes(s._id) ? 'btn--primary' : 'btn--secondary'}`}
                    onClick={() => toggleId('assignedStudents', s._id)}
                  >
                    {s.name} ({s.rollNumber})
                  </button>
                ))}
              </div>
            </div>
          )}

          {!isStaffOrAdmin && !editingProposal && form.mode === 'Group' && (
            <div className="form-field form-field--full">
              <label className="form-label">Your Verified Group</label>
              <select
                className="select"
                value={form.assignedGroups[0] || ''}
                onChange={(e) => setForm({ ...form, assignedGroups: e.target.value ? [e.target.value] : [] })}
              >
                {verifiedGroups.length === 0 ? (
                  <option value="">No Verified Group found — form & verify a group first</option>
                ) : (
                  verifiedGroups.map((g) => (
                    <option key={g._id} value={g._id}>
                      {g.name}
                    </option>
                  ))
                )}
              </select>
            </div>
          )}

          <div className="form-field form-field--full">
            <label className="form-label">Reference Attachments (Optional)</label>
            <DragDropUpload files={files} setFiles={setFiles} hint="Attach spec sheets, rubric PDFs, or starter archives" />
          </div>
        </form>
      </AnimatedModal>

      {/* Staff Proposal Review Modal */}
      <AnimatedModal
        open={Boolean(reviewTask)}
        onClose={() => setReviewTask(null)}
        title={`Review Student Proposal — ${reviewTask?.title || ''}`}
        footer={
          <>
            <button type="button" className="btn btn--rose" onClick={() => handleReviewDecision('reject')}>
              <XCircle size={14} /> Reject
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => handleReviewDecision('request-edits')}>
              <Edit3 size={14} /> Request Edits
            </button>
            <button type="button" className="btn btn--emerald" onClick={() => handleReviewDecision('approve')}>
              <CheckCircle2 size={14} /> Approve Into Active Task
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div className="form-field">
            <label className="form-label">Approved Deadline</label>
            <input type="date" className="input" value={reviewDeadline} onChange={(e) => setReviewDeadline(e.target.value)} />
          </div>
          <div className="form-field">
            <label className="form-label">Max Marks</label>
            <input type="number" className="input" value={reviewMaxMarks} onChange={(e) => setReviewMaxMarks(e.target.value)} />
          </div>
          <div className="form-field form-field--full">
            <label className="form-label">Faculty Review Feedback / Edit Requests</label>
            <textarea
              className="textarea"
              value={reviewFeedback}
              onChange={(e) => setReviewFeedback(e.target.value)}
              placeholder="Provide approval notes or specify required revisions..."
            />
          </div>
        </div>
      </AnimatedModal>

      {/* Student Deliverable Upload Modal */}
      <SubmissionModal
        open={Boolean(submitTask)}
        onClose={() => setSubmitTask(null)}
        task={submitTask}
        groups={verifiedGroups}
        onUploaded={() => loadData()}
      />
    </div>
  );
}
