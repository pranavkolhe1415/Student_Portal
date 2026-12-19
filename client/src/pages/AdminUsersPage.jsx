import { useCallback, useEffect, useState } from 'react';
import {
  UserPlus,
  Upload,
  Search,
  Link2,
  UserCheck,
  UserX,
  Edit3,
  Download,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { StatusPill } from '../components/common/StatusPill';
import { AnimatedModal } from '../components/common/AnimatedModal';

const SAMPLE_CSV = `name,email,role,department,batch,rollNumber,employeeId,subjects,assignedCohorts
Kiran Deshmukh,kiran.deshmukh@portal.edu,Student,Computer Science,2026-CS-B,CS2615,,,
Dr. Helena Cruz,helena.cruz@portal.edu,Staff,Data Science,,,,FAC-301,Data Mining;MLOps,2026-DS-A`;

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [roleFilter, setRoleFilter] = useState('All');
  const [deptFilter, setDeptFilter] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [mappingModalOpen, setMappingModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Typed confirmation modal for Deactivate / Activate
  const [statusTarget, setStatusTarget] = useState(null);
  const [confirmWordInput, setConfirmWordInput] = useState('');

  // Form states
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: 'Password@123',
    role: 'Student',
    department: 'Computer Science',
    batch: '2026-CS-A',
    rollNumber: '',
    employeeId: '',
    designation: '',
    subjects: '',
    assignedCohorts: '',
    assignedMentor: '',
  });

  const [csvText, setCsvText] = useState(SAMPLE_CSV);
  const [csvFile, setCsvFile] = useState(null);
  const [mappingForm, setMappingForm] = useState({
    mentorId: '',
    department: 'Computer Science',
    batch: '2026-CS-A',
  });

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (roleFilter !== 'All') params.set('role', roleFilter);
      if (deptFilter !== 'All') params.set('department', deptFilter);
      if (search.trim()) params.set('q', search.trim());

      const [userRes, dirRes] = await Promise.all([
        api.get(`/admin/users?${params.toString()}`),
        api.get('/auth/directory?role=Staff'),
      ]);
      setUsers(Array.isArray(userRes?.users) ? userRes.users : []);
      setStaffList(Array.isArray(dirRes?.users) ? dirRes.users : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load user directory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [roleFilter, deptFilter, search, addToast]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const safeUsers = Array.isArray(users) ? users : [];
  const safeStaffList = Array.isArray(staffList) ? staffList : [];
  const departments = ['All', ...new Set(safeUsers.map((u) => u?.department).filter(Boolean))];

  function openCreateModal() {
    setEditingUser(null);
    setForm({
      name: '',
      email: '',
      password: 'Password@123',
      role: 'Student',
      department: 'Computer Science',
      batch: '2026-CS-A',
      rollNumber: '',
      employeeId: '',
      designation: '',
      subjects: '',
      assignedCohorts: '',
      assignedMentor: safeStaffList[0]?._id || '',
    });
    setUserModalOpen(true);
  }

  function openEditModal(u) {
    setEditingUser(u);
    setForm({
      name: u?.name || '',
      email: u?.email || '',
      password: '',
      role: u?.role || 'Student',
      department: u?.department || 'Computer Science',
      batch: u?.batch || '2026-CS-A',
      rollNumber: u?.rollNumber || '',
      employeeId: u?.employeeId || '',
      designation: u?.designation || '',
      subjects: Array.isArray(u?.subjects) ? u.subjects.join(', ') : '',
      assignedCohorts: Array.isArray(u?.assignedCohorts) ? u.assignedCohorts.join(', ') : '',
      assignedMentor: u?.role === 'Student' ? (u?.assignedMentor?._id || '') : '',
    });
    setUserModalOpen(true);
  }

  async function handleSaveUser(e) {
    e.preventDefault();
    try {
      const payload = { ...form };
      // Strict role field isolation: assignedMentor is only for Students
      if (payload.role !== 'Student') {
        payload.assignedMentor = null;
        payload.rollNumber = '';
      } else {
        payload.employeeId = '';
        payload.subjects = '';
        payload.assignedCohorts = '';
        if (!payload.assignedMentor) payload.assignedMentor = null;
      }

      if (editingUser) {
        delete payload.password;
        await api.put(`/admin/users/${editingUser._id}`, payload);
        addToast('User record updated.', 'success');
      } else {
        await api.post('/admin/users', payload);
        addToast('New user account created.', 'success');
      }
      setUserModalOpen(false);
      fetchUsers();
    } catch (err) {
      addToast(err?.message || 'Failed to save user.', 'error');
    }
  }

  function openStatusConfirm(u) {
    setStatusTarget(u);
    setConfirmWordInput('');
  }

  async function confirmToggleActive(e) {
    e.preventDefault();
    if (!statusTarget) return;
    const expectedWord = statusTarget.isActive ? 'deactivate' : 'activate';
    if (confirmWordInput.trim().toLowerCase() !== expectedWord) {
      addToast(`Please type "${expectedWord}" to confirm.`, 'error');
      return;
    }

    try {
      await api.patch(`/admin/users/${statusTarget._id}/toggle-active`, {
        confirmText: confirmWordInput.trim().toLowerCase(),
      });
      addToast(
        `${statusTarget.name} is now ${statusTarget.isActive ? 'deactivated' : 'active'}.`,
        'info'
      );
      setStatusTarget(null);
      setConfirmWordInput('');
      fetchUsers();
    } catch (err) {
      addToast(err?.message || 'Failed to update account status.', 'error');
    }
  }

  async function confirmDeleteUser() {
    if (!deleteTarget) return;
    try {
      await api.del(`/admin/users/${deleteTarget._id}`);
      addToast(`User "${deleteTarget.name}" deleted.`, 'info');
      setDeleteTarget(null);
      fetchUsers();
    } catch (err) {
      addToast(err?.message || 'Failed to delete user.', 'error');
    }
  }

  async function handleBulkCsv(e) {
    e.preventDefault();
    try {
      let res;
      if (csvFile) {
        const fd = new FormData();
        fd.append('file', csvFile);
        res = await api.postForm('/admin/users/bulk-csv', fd);
      } else {
        res = await api.post('/admin/users/bulk-csv', { csvText });
      }
      addToast(res.message, 'success');
      setCsvModalOpen(false);
      setCsvFile(null);
      fetchUsers();
    } catch (err) {
      addToast(err?.message || 'Bulk CSV upload failed.', 'error');
    }
  }

  async function handleMapCohort(e) {
    e.preventDefault();
    try {
      const res = await api.post('/admin/mentor-mapping', mappingForm);
      addToast(res.message, 'success');
      setMappingModalOpen(false);
      fetchUsers();
    } catch (err) {
      addToast(err?.message || 'Failed to map cohort mentor.', 'error');
    }
  }

  function downloadCsvTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'portal_users_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  const expectedConfirmWord = statusTarget?.isActive ? 'deactivate' : 'activate';
  const isConfirmMatch = confirmWordInput.trim().toLowerCase() === expectedConfirmWord;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Student & Faculty Directory</h2>
          <p className="page-header__desc">
            Manage Student, Staff & Admin accounts, Employee IDs, allocated subjects, CSV imports & mentor mappings.
          </p>
        </div>
        <div className="page-header__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              setMappingForm({
                mentorId: safeStaffList[0]?._id || '',
                department: 'Computer Science',
                batch: '2026-CS-A',
              });
              setMappingModalOpen(true);
            }}
          >
            <Link2 size={15} /> Staff-Student Mapping
          </button>
          <button type="button" className="btn btn--secondary" onClick={() => setCsvModalOpen(true)}>
            <Upload size={15} /> Bulk CSV Upload
          </button>
          <button type="button" className="btn btn--primary" onClick={openCreateModal}>
            <UserPlus size={15} /> Add User
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card__header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div className="tabs">
              {['All', 'Student', 'Staff', 'Admin'].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={`tab-btn ${roleFilter === tab ? 'tab-btn--active' : ''}`}
                  onClick={() => setRoleFilter(tab)}
                >
                  {tab}
                </button>
              ))}
            </div>

            <div className="toolbar__group">
              <div className="search-box">
                <Search size={15} className="search-box__icon" />
                <input
                  className="input"
                  placeholder="Search name, email, ID/roll #..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select className="select" style={{ width: 180 }} value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d === 'All' ? 'All Departments' : d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Department & Cohort / Subjects</th>
                <th>ID / Roll</th>
                <th>Assigned Mentor</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="skeleton-line" />
                  </td>
                </tr>
              ) : safeUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
                    No users match the active filters.
                  </td>
                </tr>
              ) : (
                safeUsers.map((u) => {
                  const isSelf = u?._id === currentUser?._id;
                  const subjects = Array.isArray(u?.subjects) ? u.subjects : [];
                  return (
                    <tr key={u?._id}>
                      <td>
                        <div className="user-cell">
                          <div className="avatar avatar--sm" style={{ background: u?.avatarColor ?? '#4f46e5' }}>
                            {(u?.name ?? 'User')
                              .split(' ')
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((n) => n[0]?.toUpperCase() ?? '')
                              .join('')}
                          </div>
                          <div style={{ minWidth: 0 }}>
                            <div className="user-cell__name" style={{ maxWidth: 140 }}>{u?.name ?? 'Unnamed User'}</div>
                            <div className="user-cell__sub" style={{ maxWidth: 140 }}>{u?.email ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <StatusPill
                          status={u?.role === 'Admin' ? 'Active' : u?.role === 'Staff' ? 'Rescheduled' : 'Verified'}
                          label={u?.role ?? 'Student'}
                        />
                      </td>
                      <td style={{ maxWidth: 165 }}>
                        <div style={{ fontWeight: 500 }}>{u?.department ?? '—'}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {u?.role === 'Staff'
                            ? (subjects.length > 0 ? subjects.join(', ') : (u?.designation || 'Faculty'))
                            : u?.role === 'Student'
                            ? (u?.batch || '—')
                            : (u?.designation || 'Admin')}
                        </div>
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        {u?.employeeId || u?.rollNumber || '—'}
                      </td>
                      <td style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {u?.role === 'Student' ? (u?.assignedMentor?.name ?? '—') : '—'}
                      </td>
                      <td>
                        <StatusPill status={u?.isActive ? 'Verified' : 'Inactive'} label={u?.isActive ? 'Active' : 'Inactive'} />
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <button type="button" className="btn btn--secondary btn--sm" onClick={() => openEditModal(u)}>
                            <Edit3 size={12} /> Edit
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              className={`btn btn--sm ${u?.isActive ? 'btn--secondary' : 'btn--emerald'}`}
                              onClick={() => openStatusConfirm(u)}
                              title={u?.isActive ? 'Deactivate account' : 'Activate account'}
                            >
                              {u?.isActive ? <UserX size={12} color="#e11d48" /> : <UserCheck size={12} />}
                              <span>{u?.isActive ? 'Deactivate' : 'Activate'}</span>
                            </button>
                          )}
                          {!isSelf && (
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => setDeleteTarget(u)}
                              title="Delete user"
                              aria-label={`Delete ${u?.name ?? 'user'}`}
                            >
                              <Trash2 size={13} color="#e11d48" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit User Modal */}
      <AnimatedModal
        open={userModalOpen}
        onClose={() => setUserModalOpen(false)}
        title={editingUser ? `Edit User — ${editingUser.name}` : 'Create Student, Staff, or Admin User'}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setUserModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="user-crud-form" className="btn btn--primary">
              {editingUser ? 'Save Changes' : 'Create User'}
            </button>
          </>
        }
      >
        <form id="user-crud-form" onSubmit={handleSaveUser} className="form-grid">
          <div className="form-field">
            <label className="form-label">Full Name *</label>
            <input
              className="input"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Email *</label>
            <input
              type="email"
              className="input"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Role</label>
            <select
              className="select"
              value={form.role}
              onChange={(e) =>
                setForm({
                  ...form,
                  role: e.target.value,
                  assignedMentor: e.target.value === 'Student' ? form.assignedMentor : '',
                })
              }
            >
              <option value="Student">Student</option>
              <option value="Staff">Staff (Faculty)</option>
              <option value="Admin">Admin</option>
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Department *</label>
            <input
              className="input"
              required
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>
          {form.role === 'Student' ? (
            <>
              <div className="form-field">
                <label className="form-label">Roll Number</label>
                <input
                  className="input"
                  value={form.rollNumber}
                  onChange={(e) => setForm({ ...form, rollNumber: e.target.value })}
                  placeholder="e.g. CS2615"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Cohort / Batch</label>
                <input
                  className="input"
                  value={form.batch}
                  onChange={(e) => setForm({ ...form, batch: e.target.value })}
                  placeholder="e.g. 2026-CS-A"
                />
              </div>
              <div className="form-field form-field--full">
                <label className="form-label">Assigned Faculty Mentor (Students Only)</label>
                <select
                  className="select"
                  value={form.assignedMentor}
                  onChange={(e) => setForm({ ...form, assignedMentor: e.target.value })}
                >
                  <option value="">-- Unassigned --</option>
                  {safeStaffList.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.department})
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="form-field">
                <label className="form-label">Employee ID</label>
                <input
                  className="input"
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  placeholder="e.g. 22311631"
                />
              </div>
              <div className="form-field">
                <label className="form-label">Designation</label>
                <input
                  className="input"
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="e.g. Associate Professor"
                />
              </div>
              {form.role === 'Staff' && (
                <>
                  <div className="form-field form-field--full">
                    <label className="form-label">
                      <span>Allocated Subjects (comma-separated)</span>
                    </label>
                    <input
                      className="input"
                      value={form.subjects}
                      onChange={(e) => setForm({ ...form, subjects: e.target.value })}
                      placeholder="e.g. Distributed Systems, Cloud Architecture"
                    />
                  </div>
                  <div className="form-field form-field--full">
                    <label className="form-label">
                      <span>Assigned Classrooms / Cohorts (comma-separated)</span>
                    </label>
                    <input
                      className="input"
                      value={form.assignedCohorts}
                      onChange={(e) => setForm({ ...form, assignedCohorts: e.target.value })}
                      placeholder="e.g. 2026-CS-A, 2026-CS-B"
                    />
                  </div>
                </>
              )}
            </>
          )}
          {!editingUser && (
            <div className="form-field form-field--full">
              <label className="form-label">Initial Password</label>
              <input
                className="input"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
          )}
        </form>
      </AnimatedModal>

      {/* Typed Confirmation Modal for Deactivate / Activate */}
      <AnimatedModal
        open={Boolean(statusTarget)}
        onClose={() => {
          setStatusTarget(null);
          setConfirmWordInput('');
        }}
        title={statusTarget?.isActive ? `Deactivate Account — ${statusTarget?.name}` : `Activate Account — ${statusTarget?.name}`}
        subtitle={`${statusTarget?.role} • ${statusTarget?.email}`}
        footer={
          <>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                setStatusTarget(null);
                setConfirmWordInput('');
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              form="status-confirm-form"
              className={`btn ${statusTarget?.isActive ? 'btn--rose' : 'btn--emerald'}`}
              disabled={!isConfirmMatch}
            >
              {statusTarget?.isActive ? 'Confirm Deactivate' : 'Confirm Activate'}
            </button>
          </>
        }
      >
        <form id="status-confirm-form" onSubmit={confirmToggleActive} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
            {statusTarget?.isActive
              ? 'Deactivating this account immediately prevents sign-in until an Admin reactivates it.'
              : 'Activating this account restores access and resets the inactivity timer.'}
          </p>
          <div className="form-field">
            <label className="form-label">
              <span>
                Type <strong>{expectedConfirmWord}</strong> below to unlock confirmation *
              </span>
            </label>
            <input
              className="input"
              autoFocus
              placeholder={`Type "${expectedConfirmWord}"`}
              value={confirmWordInput}
              onChange={(e) => setConfirmWordInput(e.target.value)}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Bulk CSV Modal */}
      <AnimatedModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        title="Bulk CSV User Import"
        subtitle="Upload a .csv file or paste CSV rows (columns: name, email, role, department, batch, rollNumber, employeeId, subjects, assignedCohorts)"
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={downloadCsvTemplate}>
              <Download size={14} /> Download Template
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => setCsvModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="csv-upload-form" className="btn btn--primary">
              Import Users
            </button>
          </>
        }
      >
        <form id="csv-upload-form" onSubmit={handleBulkCsv} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Upload CSV File (Optional)</label>
            <input
              type="file"
              accept=".csv,text/csv"
              className="input"
              onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Or Paste CSV Payload Directly</label>
            <textarea
              className="textarea"
              style={{ minHeight: 140, fontFamily: 'var(--font-mono)', fontSize: 12 }}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Staff-Student Mapping Modal */}
      <AnimatedModal
        open={mappingModalOpen}
        onClose={() => setMappingModalOpen(false)}
        title="Staff-Student Cohort Mapping"
        subtitle="Link a faculty mentor to all students in a department and batch"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setMappingModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="cohort-map-form" className="btn btn--primary">
              Apply Cohort Mapping
            </button>
          </>
        }
      >
        <form id="cohort-map-form" onSubmit={handleMapCohort} className="form-grid">
          <div className="form-field form-field--full">
            <label className="form-label">Faculty Mentor *</label>
            <select
              className="select"
              required
              value={mappingForm.mentorId}
              onChange={(e) => setMappingForm({ ...mappingForm, mentorId: e.target.value })}
            >
              <option value="">-- Select Faculty --</option>
              {safeStaffList.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name} ({s.department})
                </option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label className="form-label">Department</label>
            <input
              className="input"
              value={mappingForm.department}
              onChange={(e) => setMappingForm({ ...mappingForm, department: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Batch / Cohort</label>
            <input
              className="input"
              value={mappingForm.batch}
              onChange={(e) => setMappingForm({ ...mappingForm, batch: e.target.value })}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Delete Confirmation Modal */}
      <AnimatedModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Confirm User Deletion"
        subtitle={deleteTarget ? `Remove ${deleteTarget.name} (${deleteTarget.email}) permanently?` : ''}
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setDeleteTarget(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn--rose" onClick={confirmDeleteUser}>
              <Trash2 size={14} /> Delete User
            </button>
          </>
        }
      >
        <p style={{ fontSize: 13.5, color: 'var(--text-secondary)' }}>
          This action permanently deletes the user record from MongoDB. If you want to preserve historical submissions and
          grades, use the Deactivate action instead.
        </p>
      </AnimatedModal>
    </div>
  );
}
