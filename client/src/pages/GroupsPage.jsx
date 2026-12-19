import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderPlus,
  CheckCircle2,
  XCircle,
  Users,
  SlidersHorizontal,
  Send,
  Search,
  BookOpen,
  ClipboardList,
  Copy,
  ArrowRight,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { EmptyState } from '../components/common/EmptyState';

function FastStudentPicker({ students = [], selectedIds = [], onChange, excludeUserId = null }) {
  const [query, setQuery] = useState('');

  const availableStudents = useMemo(
    () => (Array.isArray(students) ? students.filter((s) => s?._id !== excludeUserId) : []),
    [students, excludeUserId]
  );

  const batches = useMemo(
    () => [...new Set(availableStudents.map((s) => s?.batch).filter(Boolean))].sort(),
    [availableStudents]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return availableStudents;
    return availableStudents.filter(
      (s) =>
        s?.name?.toLowerCase().includes(q) ||
        s?.rollNumber?.toLowerCase().includes(q) ||
        s?.batch?.toLowerCase().includes(q) ||
        s?.department?.toLowerCase().includes(q)
    );
  }, [availableStudents, query]);

  function toggleStudent(id) {
    onChange(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
  }

  function addCohort(batch) {
    const cohortIds = availableStudents.filter((s) => s?.batch === batch).map((s) => s._id);
    onChange([...new Set([...selectedIds, ...cohortIds])]);
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search-box" style={{ flex: 1, minWidth: 180 }}>
          <Search size={14} className="search-box__icon" />
          <input
            className="input"
            placeholder="Search student by name, roll #, or batch..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {selectedIds.length > 0 && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onChange([])}>
            Clear ({selectedIds.length})
          </button>
        )}
      </div>

      {batches.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Quick-add Cohort:
          </span>
          {batches.map((b) => {
            const count = availableStudents.filter((s) => s?.batch === b).length;
            return (
              <button
                key={b}
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => addCohort(b)}
              >
                + {b} ({count})
              </button>
            );
          })}
        </div>
      )}

      <div
        style={{
          maxHeight: 160,
          overflowY: 'auto',
          border: '1px solid var(--border)',
          borderRadius: 10,
          padding: 8,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          background: 'var(--bg-primary)',
        }}
      >
        {filtered.length === 0 ? (
          <span style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 6 }}>No matching students.</span>
        ) : (
          filtered.map((s) => {
            const active = selectedIds.includes(s._id);
            return (
              <button
                key={s._id}
                type="button"
                className={`btn btn--sm ${active ? 'btn--primary' : 'btn--secondary'}`}
                onClick={() => toggleStudent(s._id)}
              >
                {s.name} ({s.rollNumber || s.batch})
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function GroupsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  // Student create group modal (Student chooses their own Faculty Guide)
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    subject: 'Capstone Project',
    description: '',
    mentorId: '',
    memberIds: [],
    invitedPeerIds: [],
    submitNow: true,
  });

  // Teacher Verify / Modify modal (works BOTH pre-verification AND post-verification)
  const [inspectGroup, setInspectGroup] = useState(null);
  const [modifyName, setModifyName] = useState('');
  const [modifySubject, setModifySubject] = useState('');
  const [modifyDescription, setModifyDescription] = useState('');
  const [modifyMemberIds, setModifyMemberIds] = useState([]);
  const [modifyLeaderId, setModifyLeaderId] = useState('');
  const [staffRemarks, setStaffRemarks] = useState('');

  const isStaff = user?.role === 'Staff';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, sRes, fRes] = await Promise.all([
        api.get('/groups'),
        api.get('/auth/directory?role=Student'),
        api.get('/auth/directory?role=Staff'),
      ]);
      setGroups(Array.isArray(gRes?.groups) ? gRes.groups : []);
      setStudents(Array.isArray(sRes?.users) ? sRes.users : []);
      setStaffList(Array.isArray(fRes?.users) ? fRes.users : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load groups.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeStudents = Array.isArray(students) ? students : [];
  const safeStaffList = Array.isArray(staffList) ? staffList : [];

  const statusCounts = useMemo(
    () => ({
      All: safeGroups.length,
      'Pending Verification': safeGroups.filter((g) => g?.status === 'Pending Verification').length,
      Verified: safeGroups.filter((g) => g?.status === 'Verified').length,
      Rejected: safeGroups.filter((g) => g?.status === 'Rejected').length,
    }),
    [safeGroups]
  );

  const filteredGroups = useMemo(() => {
    if (statusFilter === 'All') return safeGroups;
    return safeGroups.filter((g) => g?.status === statusFilter);
  }, [safeGroups, statusFilter]);

  function openInspect(g) {
    const memberIds = (g?.members || []).map((m) => m?._id ?? m);
    setInspectGroup(g);
    setModifyName(g?.name || '');
    setModifySubject(g?.subject || 'Capstone Project');
    setModifyDescription(g?.description || '');
    setModifyMemberIds(memberIds);
    setModifyLeaderId(g?.leader?._id ?? memberIds[0] ?? '');
    setStaffRemarks(g?.staffRemarks || '');
  }

  function handleModifyMembersChange(nextIds) {
    setModifyMemberIds(nextIds);
    if (!nextIds.includes(modifyLeaderId)) {
      setModifyLeaderId(nextIds[0] || '');
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    try {
      await api.post('/groups', {
        name: createForm.name,
        subject: createForm.subject,
        description: createForm.description,
        mentorId: createForm.mentorId || safeStaffList[0]?._id,
        memberIds: createForm.memberIds,
        invitedPeerIds: createForm.invitedPeerIds,
        submitNow: createForm.submitNow,
      });
      addToast(
        createForm.submitNow
          ? 'Project group created & verification request sent to your selected Faculty Guide!'
          : 'Draft group saved.',
        'success'
      );
      setCreateOpen(false);
      setCreateForm({
        name: '',
        subject: 'Capstone Project',
        description: '',
        mentorId: '',
        memberIds: [],
        invitedPeerIds: [],
        submitNow: true,
      });
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to create group.', 'error');
    }
  }

  async function handleInviteAction(groupId, action) {
    try {
      await api.post(`/groups/${groupId}/respond-invite`, { action });
      addToast(action === 'accept' ? 'Joined project group!' : 'Invitation declined.', 'info');
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to respond to invite.', 'error');
    }
  }

  async function handleSubmitForVerification(groupId) {
    try {
      await api.post(`/groups/${groupId}/submit`, {});
      addToast('Group submitted to Faculty Guide for verification.', 'success');
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to submit group.', 'error');
    }
  }

  async function handleTeacherDecision(action) {
    if (!inspectGroup) return;
    try {
      await api.patch(`/groups/${inspectGroup._id}/verify`, {
        action,
        name: modifyName,
        subject: modifySubject,
        description: modifyDescription,
        memberIds: modifyMemberIds,
        leaderId: modifyLeaderId,
        staffRemarks,
      });
      addToast(
        action === 'verify'
          ? 'Group verified!'
          : action === 'reject'
          ? 'Group rejected with remarks.'
          : 'Group details & roster updated.',
        'success'
      );
      setInspectGroup(null);
      loadData();
    } catch (err) {
      addToast(err?.message || 'Failed to update group.', 'error');
    }
  }

  function copyGroupCode(code) {
    navigator.clipboard?.writeText(code);
    addToast(`Copied group code "${code}"`, 'info');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Project Groups</h2>
          <p className="page-header__desc">
            {isStaff
              ? 'Review, verify, and modify project groups where students selected you as their Internal Guide.'
              : 'Create a project group, choose your Faculty Guide, and open your team workspace.'}
          </p>
        </div>
        <div className="page-header__actions">
          {user?.role === 'Student' && (
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setCreateForm((prev) => ({
                  ...prev,
                  mentorId: prev.mentorId || safeStaffList[0]?._id || '',
                }));
                setCreateOpen(true);
              }}
            >
              <FolderPlus size={15} /> Create Project Group
            </button>
          )}
        </div>
      </div>

      <div className="toolbar">
        <div className="tabs">
          {['All', 'Pending Verification', 'Verified', 'Rejected'].map((tab) => (
            <button
              key={tab}
              type="button"
              className={`tab-btn ${statusFilter === tab ? 'tab-btn--active' : ''}`}
              onClick={() => setStatusFilter(tab)}
            >
              {tab} ({statusCounts[tab] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
        </div>
      ) : filteredGroups.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title="No project groups found"
            description={
              isStaff
                ? 'Groups where students select you as their Faculty Guide will appear here.'
                : 'Create a project group and select your Faculty Guide to begin.'
            }
          />
        </div>
      ) : (
        <div className="grid-2">
          {filteredGroups.map((g) => {
            const members = Array.isArray(g?.members) ? g.members : [];
            const invitedPeers = Array.isArray(g?.invitedPeers) ? g.invitedPeers : [];
            const linkedTasks = Array.isArray(g?.linkedTasks) ? g.linkedTasks : [];
            const isInvited = invitedPeers.some((p) => (p?._id ?? p) === user?._id);
            const isMember = members.some((m) => (m?._id ?? m) === user?._id) || (g?.leader?._id ?? g?.leader) === user?._id;
            const canSubmit = user?.role === 'Student' && isMember && ['Draft', 'Rejected'].includes(g?.status);

            return (
              <div key={g._id} className="card card--interactive" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className="status-pill status-pill--indigo">{g.subject || 'Capstone Project'}</span>
                      {g.groupCode && (
                        <button
                          type="button"
                          onClick={() => copyGroupCode(g.groupCode)}
                          className="btn btn--ghost btn--sm tabular-nums"
                          style={{ padding: '2px 8px', fontSize: 11.5, border: '1px solid var(--border)' }}
                          title="Copy Group Code"
                        >
                          <span>{g.groupCode}</span>
                          <Copy size={11} />
                        </button>
                      )}
                    </div>
                    <h3 style={{ fontSize: 17, fontWeight: 700 }}>{g.name}</h3>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {g.department} • Cohort {g.batch} • {members.length} Member(s)
                    </div>
                  </div>
                  <StatusPill status={g.status} />
                </div>

                {g.description && <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{g.description}</p>}

                {/* Internal Guide / Faculty Mentor & Team Lead Summary */}
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    border: '1px solid var(--primary-border)',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      Internal Guide
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                      <BookOpen size={13} /> {g.mentor?.name || 'Unselected'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      Team Lead
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-main)' }}>
                      {g.leader?.name || '—'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {members.map((m) => (
                    <span
                      key={m._id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        padding: '3px 9px',
                        borderRadius: 999,
                        background: 'var(--bg-primary)',
                        border: '1px solid var(--border)',
                        fontSize: 12,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{m.name}</span>
                      {g.leader?._id === m._id && (
                        <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--primary)' }}>LEAD</span>
                      )}
                    </span>
                  ))}
                </div>

                {linkedTasks.length > 0 && (
                  <div style={{ padding: '8px 12px', borderRadius: 10, background: 'var(--bg-primary)', border: '1px solid var(--border)', fontSize: 12.5 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                      <ClipboardList size={12} /> Problem Statement
                    </div>
                    {linkedTasks.map((t) => (
                      <div key={t._id}>
                        <strong>{t.title}</strong> ({t.proposalStatus})
                      </div>
                    ))}
                  </div>
                )}

                {g.staffRemarks && (
                  <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 12.5 }}>
                    <strong>Guide Remarks:</strong> {g.staffRemarks}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {isInvited && (
                      <>
                        <button type="button" className="btn btn--emerald btn--sm" onClick={() => handleInviteAction(g._id, 'accept')}>
                          Accept Invite
                        </button>
                        <button type="button" className="btn btn--secondary btn--sm" onClick={() => handleInviteAction(g._id, 'decline')}>
                          Decline
                        </button>
                      </>
                    )}
                    {canSubmit && (
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => handleSubmitForVerification(g._id)}>
                        <Send size={13} /> Resubmit
                      </button>
                    )}
                    {isStaff && (
                      <button type="button" className="btn btn--secondary btn--sm" onClick={() => openInspect(g)}>
                        <SlidersHorizontal size={13} /> {g.status === 'Verified' ? 'Modify Group' : 'Verify / Modify'}
                      </button>
                    )}
                  </div>

                  {(isStaff || isMember) && (
                    <Link to={`/groups/${g._id}`} className="btn btn--primary btn--sm">
                      <span>PROCEED</span>
                      <ArrowRight size={13} />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Student Create Group Modal */}
      <AnimatedModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        wide
        title="Create Project Group"
        subtitle="Select your team members and choose your Faculty Guide for verification"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="create-group-form" className="btn btn--primary">
              {createForm.submitNow ? 'Create & Request Verification' : 'Save Draft'}
            </button>
          </>
        }
      >
        <form id="create-group-form" onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Group / Project Title *</label>
              <input
                className="input"
                required
                placeholder="e.g. Distributed Vision Team"
                value={createForm.name}
                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
              />
            </div>
            <div className="form-field">
              <label className="form-label">Subject / Track *</label>
              <input
                className="input"
                required
                placeholder="e.g. Distributed Systems"
                value={createForm.subject}
                onChange={(e) => setCreateForm({ ...createForm, subject: e.target.value })}
              />
            </div>
          </div>

          <div className="form-field">
            <label className="form-label">Select Faculty Guide (Internal Guide) *</label>
            <select
              className="select"
              required
              value={createForm.mentorId}
              onChange={(e) => setCreateForm({ ...createForm, mentorId: e.target.value })}
            >
              <option value="">-- Choose Your Faculty Guide --</option>
              {safeStaffList.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.department}){Array.isArray(s.subjects) && s.subjects.length > 0 ? ` — ${s.subjects.join(', ')}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label className="form-label">Project Focus / Description</label>
            <textarea
              className="textarea"
              placeholder="Briefly describe your project scope and team roles..."
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
            />
          </div>

          <div className="form-field">
            <label className="form-label">Add Group Members ({createForm.memberIds.length} peers selected)</label>
            <FastStudentPicker
              students={safeStudents}
              selectedIds={createForm.memberIds}
              excludeUserId={user?._id}
              onChange={(ids) => setCreateForm({ ...createForm, memberIds: ids })}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500 }}>
            <input
              type="checkbox"
              checked={createForm.submitNow}
              onChange={(e) => setCreateForm({ ...createForm, submitNow: e.target.checked })}
            />
            Send verification request to selected Faculty Guide immediately
          </label>
        </form>
      </AnimatedModal>

      {/* Teacher Verify & Post-Verification Modify Modal (NO Admin lock) */}
      <AnimatedModal
        open={Boolean(inspectGroup)}
        onClose={() => setInspectGroup(null)}
        wide
        title={`Guide Review & Edit — ${inspectGroup?.name || ''}`}
        subtitle={`Group Code: ${inspectGroup?.groupCode || ''} • You can modify members, Team Lead, and details before or after verification`}
        footer={
          <>
            {inspectGroup?.status !== 'Verified' && (
              <button type="button" className="btn btn--rose" onClick={() => handleTeacherDecision('reject')}>
                <XCircle size={15} /> Reject
              </button>
            )}
            <button type="button" className="btn btn--secondary" onClick={() => handleTeacherDecision('modify')}>
              Save Changes
            </button>
            {inspectGroup?.status !== 'Verified' && (
              <button type="button" className="btn btn--emerald" onClick={() => handleTeacherDecision('verify')}>
                <CheckCircle2 size={15} /> Verify Group
              </button>
            )}
          </>
        }
      >
        {inspectGroup && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Group Title</label>
                <input className="input" value={modifyName} onChange={(e) => setModifyName(e.target.value)} />
              </div>
              <div className="form-field">
                <label className="form-label">Subject / Track</label>
                <input className="input" value={modifySubject} onChange={(e) => setModifySubject(e.target.value)} />
              </div>
              <div className="form-field">
                <label className="form-label">Team Lead</label>
                <select className="select" value={modifyLeaderId} onChange={(e) => setModifyLeaderId(e.target.value)}>
                  {safeStudents
                    .filter((s) => modifyMemberIds.includes(s._id))
                    .map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.rollNumber})
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Internal Guide</label>
                <input className="input" disabled value={inspectGroup.mentor?.name || user?.name} />
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">Group Members ({modifyMemberIds.length} active)</label>
              <FastStudentPicker
                students={safeStudents}
                selectedIds={modifyMemberIds}
                onChange={handleModifyMembersChange}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Description</label>
              <textarea
                className="textarea"
                value={modifyDescription}
                onChange={(e) => setModifyDescription(e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label">Guide Remarks</label>
              <textarea
                className="textarea"
                placeholder="Notes for the student team..."
                value={staffRemarks}
                onChange={(e) => setStaffRemarks(e.target.value)}
              />
            </div>
          </div>
        )}
      </AnimatedModal>
    </div>
  );
}
