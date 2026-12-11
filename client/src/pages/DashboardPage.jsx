import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  Users,
  FolderKanban,
  ClipboardList,
  FileCheck2,
  CalendarClock,
  ArrowUpRight,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { StatCard } from '../components/common/StatCard';
import { StatusPill } from '../components/common/StatusPill';

const DEFAULT_SUB_STATS = {
  totalCount: 0,
  submittedCount: 0,
  evaluatedCount: 0,
  ratioPercent: 0,
};

export function DashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const rootRef = useRef(null);
  const [overview, setOverview] = useState(null);
  const [groups, setGroups] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [subStats, setSubStats] = useState(DEFAULT_SUB_STATS);
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const requests = [
          api.get('/groups'),
          api.get('/tasks'),
          api.get('/submissions'),
          api.get('/meetings'),
        ];
        if (user?.role === 'Admin') {
          requests.push(api.get('/admin/overview'));
        }
        const results = await Promise.all(requests);
        if (cancelled) return;

        setGroups(Array.isArray(results[0]?.groups) ? results[0].groups : []);
        setTasks(Array.isArray(results[1]?.tasks) ? results[1].tasks : []);
        setSubmissions(Array.isArray(results[2]?.submissions) ? results[2].submissions : []);
        setSubStats(results[2]?.stats ?? DEFAULT_SUB_STATS);
        setMeetings(Array.isArray(results[3]?.meetings) ? results[3].meetings : []);
        if (results[4]?.overview) {
          setOverview(results[4].overview);
        }
      } catch (err) {
        if (!cancelled) {
          addToast(err?.message || 'Failed to load dashboard metrics.', 'error');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [user?.role, addToast]);

  useEffect(() => {
    if (loading || !rootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-stagger-card', {
        y: 16,
        opacity: 0,
        duration: 0.45,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'transform',
      });
    }, rootRef);
    return () => ctx.revert();
  }, [loading, overview]);

  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeSubmissions = Array.isArray(submissions) ? submissions : [];
  const safeMeetings = Array.isArray(meetings) ? meetings : [];
  const departmentStats = Array.isArray(overview?.departmentStats) ? overview.departmentStats : [];

  const pendingGroupsCount = safeGroups.filter((g) => g?.status === 'Pending Verification').length;
  const pendingProposalsCount = safeTasks.filter((t) => t?.proposalStatus === 'Pending Review').length;
  const upcomingMeetings = safeMeetings.filter((m) => m?.status !== 'Cancelled').slice(0, 4);

  const submittedCount = subStats?.submittedCount ?? 0;
  const totalCount = subStats?.totalCount ?? 0;
  const evaluatedCount = subStats?.evaluatedCount ?? 0;
  const ratioPercent = subStats?.ratioPercent ?? 0;

  return (
    <div ref={rootRef} style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <div className="page-header">
        <div>
          <h2 className="page-header__title">Welcome back, {user?.name ?? 'User'}</h2>
          <p className="page-header__desc">
            {user?.role === 'Admin' && 'System-wide academic governance, faculty mappings, and live deliverable ratios.'}
            {user?.role === 'Staff' && 'Verify student teams, review problem statement proposals, grade deliverables, and lock MOMs.'}
            {user?.role === 'Student' &&
              `Track your verified project groups, problem statements, versioned submissions, and mentor meetings.${
                user?.assignedMentor?.name ? ` Mentor: ${user.assignedMentor.name}` : ''
              }`}
          </p>
        </div>
        <div className="page-header__actions">
          <Link to="/tasks" className="btn btn--secondary">
            <ClipboardList size={15} /> Problem Statements
          </Link>
          <Link to="/submissions" className="btn btn--primary">
            <FileCheck2 size={15} /> Deliverables Workspace
          </Link>
        </div>
      </div>

      {/* KPI Stat Grid */}
      {user?.role === 'Admin' && overview ? (
        <div key="admin-stats-grid" className="grid-stats">
          <StatCard
            label="Total Students"
            value={overview?.totalStudents ?? 0}
            foot={`${overview?.activeStudents ?? 0} active accounts`}
            icon={GraduationCap}
          />
          <StatCard
            label="Active Faculty"
            value={overview?.activeFaculty ?? 0}
            foot={`${overview?.totalFaculty ?? 0} total staff`}
            icon={Users}
            accent="#0891b2"
            accentBg="#f0f9ff"
          />
          <StatCard
            label="Ongoing Projects"
            value={overview?.ongoingProjects ?? 0}
            foot={`${overview?.verifiedGroups ?? 0} verified groups • ${overview?.pendingProposals ?? 0} pending proposals`}
            icon={FolderKanban}
            accent="#059669"
            accentBg="#ecfdf5"
          />
          <StatCard
            label="Submission Ratio"
            value={overview?.submissionRatio ?? 0}
            suffix="%"
            foot={`${overview?.completedSubmissions ?? 0} / ${overview?.totalSubmissions ?? 0} deliverables turned in`}
            icon={FileCheck2}
            accent="#d97706"
            accentBg="#fffbeb"
          />
        </div>
      ) : (
        <div key="member-stats-grid" className="grid-stats">
          <StatCard
            label="Project Groups"
            value={safeGroups.length}
            foot={pendingGroupsCount > 0 ? `${pendingGroupsCount} pending verification` : 'All groups synced'}
            icon={FolderKanban}
          />
          <StatCard
            label="Active Problem Statements"
            value={safeTasks.filter((t) => ['Active', 'Approved'].includes(t?.proposalStatus)).length}
            foot={`${pendingProposalsCount} proposal(s) in review`}
            icon={ClipboardList}
            accent="#0891b2"
            accentBg="#f0f9ff"
          />
          <StatCard
            label="Submission Ratio"
            value={ratioPercent}
            suffix="%"
            foot={`${submittedCount} / ${totalCount} submitted • ${evaluatedCount} graded`}
            icon={FileCheck2}
            accent="#059669"
            accentBg="#ecfdf5"
          />
          <StatCard
            label="Scheduled Meetings"
            value={safeMeetings.length}
            foot={`${safeMeetings.filter((m) => m?.status === 'Reschedule Pending').length} reschedule request(s)`}
            icon={CalendarClock}
            accent="#7c3aed"
            accentBg="#f5f3ff"
          />
        </div>
      )}

      {/* Main Split Cards */}
      <div className="grid-asymmetric">
        <div className="card gsap-stagger-card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Live Deliverable & Evaluation Pulse</h3>
              <p className="card__subtitle">
                Tracking {submittedCount} of {totalCount} assigned deliverables ({ratioPercent}%)
              </p>
            </div>
            <Link to="/submissions" className="btn btn--ghost btn--sm">
              View All <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>
                <span>Overall Completion Progress</span>
                <span className="tabular-nums">{submittedCount} / {totalCount}</span>
              </div>
              <div className="progress">
                <div className="progress__bar progress__bar--emerald" style={{ width: `${ratioPercent}%` }} />
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Problem Statement</th>
                    <th>Assignee</th>
                    <th>Status</th>
                    <th>Marks</th>
                  </tr>
                </thead>
                <tbody>
                  {safeSubmissions.slice(0, 5).map((sub) => (
                    <tr key={sub._id}>
                      <td style={{ fontWeight: 600 }}>{sub?.task?.title ?? 'Task'}</td>
                      <td>{sub?.group?.name ?? sub?.student?.name ?? '—'}</td>
                      <td>
                        <StatusPill status={sub?.status ?? 'Pending'} />
                      </td>
                      <td className="tabular-nums">
                        {sub?.marks !== null && sub?.marks !== undefined ? `${sub.marks} / ${sub?.task?.maxMarks ?? 100}` : '—'}
                      </td>
                    </tr>
                  ))}
                  {safeSubmissions.length === 0 && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        No deliverable trackers yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="card gsap-stagger-card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Upcoming Meetings & MOM</h3>
              <p className="card__subtitle">RSVP status, reschedules & minutes</p>
            </div>
            <Link to="/meetings" className="btn btn--ghost btn--sm">
              Calendar <ArrowUpRight size={14} />
            </Link>
          </div>
          <div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {upcomingMeetings.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No meetings scheduled.</div>
            ) : (
              upcomingMeetings.map((m) => (
                <div
                  key={m._id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-primary)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>{m?.title ?? 'Meeting'}</span>
                    <StatusPill status={m?.mom?.momLocked ? 'Completed' : (m?.status ?? 'Scheduled')} />
                  </div>
                  <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {m?.scheduledAt ? new Date(m.scheduledAt).toLocaleString() : 'TBD'} • {m?.durationMinutes ?? 45} min
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m?.venueOrLink ?? '—'}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {user?.role === 'Admin' && departmentStats.length > 0 && (
        <div className="card gsap-stagger-card">
          <div className="card__header">
            <div>
              <h3 className="card__title">Department Cohort Distribution</h3>
              <p className="card__subtitle">Active student and faculty allocation across academic departments</p>
            </div>
            <Link to="/admin/users" className="btn btn--secondary btn--sm">
              Manage Directory
            </Link>
          </div>
          <div className="card__body">
            <div className="grid-3">
              {departmentStats.map((dept, idx) => (
                <div
                  key={dept?._id ?? idx}
                  style={{
                    padding: 16,
                    borderRadius: 12,
                    border: '1px solid var(--border)',
                    background: 'var(--bg-primary)',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{dept?._id ?? 'General'}</div>
                  <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 13 }} className="tabular-nums">
                    <span>
                      <strong>{dept?.students ?? 0}</strong> Students
                    </span>
                    <span>
                      <strong>{dept?.staff ?? 0}</strong> Faculty
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
