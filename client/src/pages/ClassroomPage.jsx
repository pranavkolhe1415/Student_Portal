import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { School, Plus, Copy, KeyRound, Users, ClipboardList, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { AnimatedModal } from '../components/common/AnimatedModal';
import { EmptyState } from '../components/common/EmptyState';

export function ClassroomPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [classrooms, setClassrooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ subjectName: '', section: '', description: '' });

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');

  const isStaff = user?.role === 'Staff';

  const loadClassrooms = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api.get('/classrooms');
      setClassrooms(Array.isArray(data?.classrooms) ? data.classrooms : []);
    } catch (err) {
      addToast(err?.message || 'Failed to load classrooms.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadClassrooms();
  }, [loadClassrooms]);

  async function handleCreateClassroom(e) {
    e.preventDefault();
    try {
      const res = await api.post('/classrooms', createForm);
      addToast(`Classroom "${res.classroom.subjectName}" created! Code: ${res.classroom.joiningCode}`, 'success');
      setCreateOpen(false);
      setCreateForm({ subjectName: '', section: '', description: '' });
      loadClassrooms();
    } catch (err) {
      addToast(err?.message || 'Failed to create classroom.', 'error');
    }
  }

  async function handleJoinClassroom(e) {
    e.preventDefault();
    try {
      const res = await api.post('/classrooms/join', { joiningCode: joinCode });
      addToast(res.message || 'Enrolled in classroom!', 'success');
      setJoinOpen(false);
      setJoinCode('');
      loadClassrooms();
    } catch (err) {
      addToast(err?.message || 'Invalid joining code.', 'error');
    }
  }

  function copyCode(code) {
    navigator.clipboard?.writeText(code);
    addToast(`Copied joining code "${code}"`, 'info');
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">{isStaff ? 'My Classrooms' : 'Enrolled Classrooms'}</h2>
          <p className="page-header__desc">
            {isStaff
              ? 'Create subject classrooms, share auto-generated joining codes, post study materials, and grade assessments.'
              : 'Join a teacher\'s classroom using its joining code to access announcements, materials, and To-Do assignments.'}
          </p>
        </div>
        <div className="page-header__actions">
          {isStaff ? (
            <button type="button" className="btn btn--primary" onClick={() => setCreateOpen(true)}>
              <Plus size={15} /> Create Classroom
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={() => setJoinOpen(true)}>
              <KeyRound size={15} /> Join Classroom
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 24 }}>
          <div className="skeleton-line" />
        </div>
      ) : classrooms.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={School}
            title={isStaff ? 'No classrooms created yet' : 'No enrolled classrooms yet'}
            description={
              isStaff
                ? 'Click "Create Classroom" to generate a joining code for your students.'
                : 'Click "Join Classroom" and enter the 6-character code shared by your teacher.'
            }
          />
        </div>
      ) : (
        <div className="grid-3">
          {classrooms.map((cls) => (
            <div key={cls._id} className="card card--interactive" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              <div
                style={{
                  padding: '18px 20px',
                  background: 'linear-gradient(135deg, #312e81 0%, #4f46e5 100%)',
                  color: '#fff',
                }}
              >
                <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 600 }}>{cls.section}</div>
                <h3 style={{ fontSize: 17, fontWeight: 700, marginTop: 4 }}>{cls.subjectName}</h3>
                <div style={{ fontSize: 12.5, opacity: 0.9, marginTop: 6 }}>
                  {cls.teacher?.name || 'Faculty'}
                </div>
              </div>

              <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
                {cls.description && (
                  <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{cls.description}</p>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 12px',
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    border: '1px solid var(--primary-border)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                      Joining Code
                    </div>
                    <div className="tabular-nums" style={{ fontWeight: 800, fontSize: 15, color: 'var(--primary)', letterSpacing: '0.08em' }}>
                      {cls.joiningCode}
                    </div>
                  </div>
                  <button type="button" className="btn btn--secondary btn--sm" onClick={() => copyCode(cls.joiningCode)}>
                    <Copy size={13} /> Copy
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 16, fontSize: 12.5, color: 'var(--text-muted)' }} className="tabular-nums">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Users size={14} /> {cls.enrolledStudents?.length ?? 0} Students
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <ClipboardList size={14} /> {cls.assessmentCount ?? 0} Assessments
                  </span>
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                  <Link to={`/classroom/${cls._id}`} className="btn btn--primary" style={{ width: '100%' }}>
                    <span>Open Classroom</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Teacher Create Classroom Modal */}
      <AnimatedModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Subject Classroom"
        subtitle="Generates a unique 6-character alphanumeric joining code automatically"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="create-classroom-form" className="btn btn--primary">
              Create Classroom
            </button>
          </>
        }
      >
        <form id="create-classroom-form" onSubmit={handleCreateClassroom} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Subject Name *</label>
            <input
              className="input"
              required
              placeholder="e.g. Cloud Architecture"
              value={createForm.subjectName}
              onChange={(e) => setCreateForm({ ...createForm, subjectName: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Section / Batch *</label>
            <input
              className="input"
              required
              placeholder="e.g. 2026-CS-A"
              value={createForm.section}
              onChange={(e) => setCreateForm({ ...createForm, section: e.target.value })}
            />
          </div>
          <div className="form-field">
            <label className="form-label">Classroom Description</label>
            <textarea
              className="textarea"
              placeholder="Course scope, office hours, and grading notes..."
              value={createForm.description}
              onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
            />
          </div>
        </form>
      </AnimatedModal>

      {/* Student Join Classroom Modal */}
      <AnimatedModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        title="Join Classroom"
        subtitle="Ask your teacher for the 6-character Classroom Joining Code"
        footer={
          <>
            <button type="button" className="btn btn--secondary" onClick={() => setJoinOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="join-classroom-form" className="btn btn--primary">
              Join Classroom
            </button>
          </>
        }
      >
        <form id="join-classroom-form" onSubmit={handleJoinClassroom} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-field">
            <label className="form-label">Classroom Joining Code *</label>
            <input
              className="input"
              required
              placeholder="e.g. 9A1HEC"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              style={{ textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700 }}
            />
          </div>
        </form>
      </AnimatedModal>
    </div>
  );
}
