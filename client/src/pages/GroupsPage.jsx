import { useCallback, useEffect, useState } from 'react';
import { FolderPlus, CheckCircle2, XCircle, Users, SlidersHorizontal, Send } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { EmptyState } from '../components/common/EmptyState';

export function GroupsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [statusFilter, setStatusFilter] = useState('All');
  const [loading, setLoading] = useState(true);

  // Student create group modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    description: '',
    mentorId: '',
    invitedPeerIds: [],
    submitNow: true,
  });

  // Staff verify/modify modal
  const [inspectGroup, setInspectGroup] = useState(null);
  const [modifyMemberIds, setModifyMemberIds] = useState([]);
  const [modifyLeaderId, setModifyLeaderId] = useState('');
  const [modifyMentorId, setModifyMentorId] = useState('');
  const [staffRemarks, setStaffRemarks] = useState('');

  const isStaffOrAdmin = ['Admin', 'Staff'].includes(user?.role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, sRes, fRes] = await Promise.all([
        api.get(`/groups${statusFilter !== 'All' ? `?status=${encodeURIComponent(statusFilter)}` : ''}`),
        api.get('/auth/directory?role=Student'),
        api.get('/auth/directory?role=Staff'),
      ]);
      setGroups(Array.isArray(gRes?.groups) ? gRes.groups : []);
      setStudents(Array.isArray(sRes?.users) ? sRes.users : []);
      setStaffList(Array.isArray(fRes?.users) ? fRes.users : []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openInspect(g) {
    setInspectGroup(g);
    setModifyMemberIds((g.members || []).map((m) => m._id));
    setModifyLeaderId(g.leader?._id || '');
    setModifyMentorId(g.mentor?._id || '');
    setStaffRemarks(g.staffRemarks || '');
  }

  async function handleCreateGroup(e) {
    e.preventDefault();
    try {
      await api.post('/groups', {
        ...createForm,
        mentorId: createForm.mentorId || user?.assignedMentor?._id || null,
      });
      addToast(
        createForm.submitNow ? 'Project group created & submitted for staff verification!' : 'Draft group saved.',
        'success'
      );
      setCreateOpen(false);
      setCreateForm({ name: '', description: '', mentorId: '', invitedPeerIds: [], submitNow: true });
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleInviteAction(groupId, action) {
    try {
      await api.post(`/groups/${groupId}/respond-invite`, { action });
      addToast(action === 'accept' ? 'Joined project group!' : 'Invitation declined.', 'info');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleSubmitForVerification(groupId) {
    try {
      await api.post(`/groups/${groupId}/submit`, {});
      addToast('Group submitted for faculty verification.', 'success');
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  async function handleStaffDecision(action) {
    if (!inspectGroup) return;
    try {
      await api.patch(`/groups/${inspectGroup._id}/verify`, {
        action,
        memberIds: modifyMemberIds,
        leaderId: modifyLeaderId,
        mentorId: modifyMentorId || null,
        staffRemarks,
      });
      addToast(
        action === 'verify'
          ? 'Group verified!'
          : action === 'reject'
          ? 'Group rejected with remarks.'
          : 'Group roster modified.',
        'success'
      );
      setInspectGroup(null);
      loadData();
    } catch (err) {
      addToast(err.message, 'error');
    }
  }

  function toggleArrayId(list, setList, id) {
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    setList(next);
    if (modifyLeaderId === id && !next.includes(id)) {
      setModifyLeaderId(next[0] || '');
    }
  }

  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeStudents = Array.isArray(students) ? students : [];
  const safeStaffList = Array.isArray(staffList) ? staffList : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Project Groups & Verification</h2>
          <p className="page-header__desc">
            {isStaffOrAdmin
              ? 'Inspect student-formed teams, modify rosters if needed, and verify or reject groups.'
              : 'Create a self-organized project group, invite peers, and submit for faculty verification.'}
          </p>
        </div>
        <div className="page-header__actions">
          {user?.role === 'Student' && (
            <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
              <FolderPlus size={15} /> Form New Group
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
              {tab}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
        </div>
      ) : safeGroups.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title="No project groups found"
            description={
              user?.role === 'Student'
                ? 'Form a new project group and invite peers to begin collaborating.'
                : 'No groups match the selected verification filter.'
            }
          />
        </div>
      ) : (
        <div className="grid-2">
          {safeGroups.map((g) => {
            const members = Array.isArray(g?.members) ? g.members : [];
            const invitedPeers = Array.isArray(g?.invitedPeers) ? g.invitedPeers : [];
            const isInvited = invitedPeers.some((p) => (p?._id ?? p) === user?._id);
            const isMember = members.some((m) => (m?._id ?? m) === user?._id) || (g?.leader?._id ?? g?.leader) === user?._id;
            const canSubmit = user?.role === 'Student' && isMember && ['Draft', 'Rejected'].includes(g?.status);

            return (
              <div key={g._id} className="card card--interactive" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <div>
                    <h3 style={{ fontSize: 16, fontWeight: 700 }}>{g.name}</h3>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                      {g.department} • Cohort {g.batch} {g.mentor ? `• Mentor: ${g.mentor.name}` : ''}
                    </div>
                  </div>
                  <StatusPill status={g.status} />
                </div>

                {g.description && <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>{g.description}</p>}

                <div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                    Confirmed Members ({g.members?.length || 0})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {(g.members || []).map((m) => (
                      <div
                        key={m._id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          padding: '4px 10px',
                          borderRadius: 999,
                          background: 'var(--bg-primary)',
                          border: '1px solid var(--border)',
                          fontSize: 12.5,
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{m.name}</span>
                        {g.leader?._id === m._id && (
                          <span style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--primary)' }}>LEADER</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {(g.invitedPeers || []).length > 0 && (
                  <div style={{ fontSize: 12, color: 'var(--amber-text)' }}>
                    Pending Invites: {g.invitedPeers.map((p) => p.name).join(', ')}
                  </div>
                )}

                {g.staffRemarks && (
                  <div style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--bg-subtle)', fontSize: 12.5 }}>
                    <strong>Faculty Remarks:</strong> {g.staffRemarks}
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 'auto', paddingTop: 6 }}>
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
                      <Send size={13} /> Submit for Verification
                    </button>
                  )}
                  {isStaffOrAdmin && (
                    <button type="button" className="btn btn--secondary btn--sm" onClick={() => openInspect(g)}>
                      <SlidersHorizontal size={13} /> Inspect / Verify / Modify
                    </button>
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
        title="Form Self-Organized Project Group"
        subtitle="Invite peers and submit your team to faculty for verification"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="create-group-form" className="btn btn--primary">
              {createForm.submitNow ? 'Create & Submit for Verification' : 'Save Draft'}
            </button>
          </>
        }
      >
        <form id="create-group-form" onSubmit={handleCreateGroup} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Group Name *</label>
            <input
              className="input"
              required
              placeholder="e.g. Distributed Vision Team"
              value={createForm.name}
              onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Project Focus / Description</label>
            <textarea
              className="textarea"
              placeholder="Briefly describe your proposed domain and team strengths..."
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Preferred Faculty Mentor</label>
            <select
              className="select"
              value={createForm.mentorId}
              onChange={(e) => setCreateForm({ ...createForm, mentorId: e.target.value })}
            >
              <option value="">Use Assigned Mentor ({user?.assignedMentor?.name || 'Auto'})</option>
              {safeStaffList.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.department})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Invite Peers ({createForm.invitedPeerIds.length} selected)</label>
            <div style={{ maxHeight: 150, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10, padding: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {safeStudents
                .filter((s) => s._id !== user?._id)
                .map((s) => {
                  const selected = createForm.invitedPeerIds.includes(s._id);
                  return (
                    <button
                      key={s._id}
                      type="button"
                      className={`btn btn--sm ${selected ? 'btn--primary' : 'btn--secondary'}`}
                      onClick={() =>
                        setCreateForm({
                          ...createForm,
                          invitedPeerIds: selected
                            ? createForm.invitedPeerIds.filter((id) => id !== s._id)
                            : [...createForm.invitedPeerIds, s._id],
                        })
                      }
                    >
                      {s.name} ({s.rollNumber || s.department})
                    </button>
                  );
                })}
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 500 }}>
            <input
              type="checkbox"
              checked={createForm.submitNow}
              onChange={(e) => setCreateForm({ ...createForm, submitNow: e.target.checked })}
            />
            Submit immediately for Staff Verification
          </label>
        </form>
      </AnimatedModal>

      {/* Staff Verify / Modify / Reject Modal */}
      <AnimatedModal
        open={Boolean(inspectGroup)}
        onClose={() => setInspectGroup(null)}
        wide
        title={`Staff Verification — ${inspectGroup?.name || ''}`}
        subtitle="Inspect members, adjust team roster or mentor, and verify or reject"
        footer={
          <>
            <button type="button" className="btn btn--rose" onClick={() => handleStaffDecision('reject')}>
              <XCircle size={15} /> Reject
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => handleStaffDecision('modify')}>
              Save Member Modifications
            </button>
            <button type="button" className="btn btn--emerald" onClick={() => handleStaffDecision('verify')}>
              <CheckCircle2 size={15} /> Verify Group
            </button>
          </>
        }
      >
        {inspectGroup && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Team Leader</label>
                <select className="select" value={modifyLeaderId} onChange={(e) => setModifyLeaderId(e.target.value)}>
                  {safeStudents
                    .filter((s) => modifyMemberIds.includes(s._id))
                    .map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="form-field">
                <label className="form-label">Assigned Faculty Mentor</label>
                <select className="select" value={modifyMentorId} onChange={(e) => setModifyMentorId(e.target.value)}>
                  <option value="">-- Unassigned --</option>
                  {safeStaffList.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.department})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">Modify Group Members ({modifyMemberIds.length} active)</label>
              <div style={{ maxHeight: 170, overflowY: 'auto', border: '1px solid var(--border)', borderRadius: 10, padding: 10, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {safeStudents.map((s) => {
                  const active = modifyMemberIds.includes(s._id);
                  return (
                    <button
                      key={s._id}
                      type="button"
                      className={`btn btn--sm ${active ? 'btn--primary' : 'btn--secondary'}`}
                      onClick={() => toggleArrayId(modifyMemberIds, setModifyMemberIds, s._id)}
                    >
                      {s.name} ({s.rollNumber || s.batch})
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-field">
              <label className="form-label">Verification Remarks</label>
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
