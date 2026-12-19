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
  BookOpen,
  ExternalLink,
  MessageSquare,
  School,
  CheckSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useSocket } from '../context/SocketContext';
import { api } from '../services/api';
import { StatCard } from '../components/common/StatCard';
import { StatusPill } from '../components/common/StatusPill';

const DEFAULT_SUB_STATS = {
  totalCount: 0,
  submittedCount: 0,
  evaluatedCount: 0,
  ratioPercent: 0,
};

function extractMeetingUrl(venueOrLink = '') {
  const match = String(venueOrLink).match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : null;
}

export function DashboardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const socketCtx = useSocket();
  const unreadMessages = socketCtx?.unreadMessages ?? 0;

  const rootRef = useRef(null);
  const [overview, setOverview] = useState(null);
  const [groups, setGroups] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [subStats, setSubStats] = useState(DEFAULT_SUB_STATS);
  const [meetings, setMeetings] = useState([]);
  const [classrooms, setClassrooms] = useState([]);
  const [todoItems, setTodoItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const isAdmin = user?.role === 'Admin';
  const isStaff = user?.role === 'Staff';
  const isStudent = user?.role === 'Student';

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        if (isAdmin) {
          const [oRes, mRes] = await Promise.all([
            api.get('/admin/overview'),
            api.get('/meetings'),
          ]);
          if (cancelled) return;
          if (oRes?.overview) setOverview(oRes.overview);
          setMeetings(Array.isArray(mRes?.meetings) ? mRes.meetings : []);
        } else {
          const requests = [
            api.get('/groups'),
            api.get('/tasks'),
            api.get('/submissions'),
            api.get('/meetings'),
            api.get('/classrooms'),
          ];
          if (isStudent) {
            requests.push(api.get('/classrooms/todo/list'));
          }
          const results = await Promise.all(requests);
          if (cancelled) return;

          setGroups(Array.isArray(results[0]?.groups) ? results[0].groups : []);
          setTasks(Array.isArray(results[1]?.tasks) ? results[1].tasks : []);
          setSubmissions(Array.isArray(results[2]?.submissions) ? results[2].submissions : []);
          setSubStats(results[2]?.stats ?? DEFAULT_SUB_STATS);
          setMeetings(Array.isArray(results[3]?.meetings) ? results[3].meetings : []);
          setClassrooms(Array.isArray(results[4]?.classrooms) ? results[4].classrooms : []);
          if (results[5]?.items) {
            setTodoItems(Array.isArray(results[5].items) ? results[5].items : []);
          }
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
  }, [isAdmin, isStudent, addToast]);

  useEffect(() => {
    if (loading || !rootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.gsap-stagger-card', {
        y: 16,
        opacity: 0,
        duration: 0.45,
        stagger: 0.06,
        ease: 'power2.out',
        clearProps: 'opacity,transform',
      });
    }, rootRef);
    return () => ctx.revert();
  }, [loading]);

  const safeGroups = Array.isArray(groups) ? groups : [];
  const safeTasks = Array.isArray(tasks) ? tasks : [];
  const safeSubmissions = Array.isArray(submissions) ? submissions : [];
  const safeMeetings = Array.isArray(meetings) ? meetings : [];
  const safeClassrooms = Array.isArray(classrooms) ? classrooms : [];
  const safeTodoItems = Array.isArray(todoItems) ? todoItems : [];
  const departmentStats = Array.isArray(overview?.departmentStats) ? overview.departmentStats : [];
  const recentUsers = Array.isArray(overview?.recentUsers) ? overview.recentUsers : [];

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
            {isAdmin && 'Institutional user governance, Staff directory oversight, and real-time Staff messaging.'}
            {isStaff && 'Manage your Classrooms, guided Project Groups, Problem Statements, and Student meetings.'}
            {isStudent && 'Access your Enrolled Classrooms, To-Do assignments, Project Group workspace, and meeting links.'}
          </p>
        </div>
        <div className="page-header__actions">
          {isAdmin ? (
            <>
              <Link to="/admin/users" className="btn btn--secondary">
                <Users size={15} /> Users & Mapping
              </Link>
              <Link to="/messages" className="btn btn--primary">
                <MessageSquare size={15} /> Staff Messages {unreadMessages > 0 ? `(${unreadMessages})` : ''}
              </Link>
            </>
          ) : (
            <>
              <Link to="/classroom" className="btn btn--secondary">
                <School size={15} /> {isStaff ? 'My Classrooms' : 'Enrolled Classrooms'}
              </Link>
              <Link to={isStaff ? '/groups' : '/todo'} className="btn btn--primary">
                {isStaff ? <FolderKanban size={15} /> : <CheckSquare size={15} />}
                <span>{isStaff ? 'Guided Project Groups' : 'Student To-Do'}</span>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* ADMIN OVERVIEW — Strictly Governance + Staff Messaging Only */}
      {isAdmin ? (
        <>
          <div key="admin-stats-grid" className="grid-3">
            <StatCard
              label="Total Staff (Faculty)"
              value={overview?.totalFaculty ?? 0}
              foot={`${overview?.activeFaculty ?? 0} active • ${overview?.inactiveFaculty ?? 0} inactive`}
              icon={Users}
              accent="#0891b2"
              accentBg="#f0f9ff"
            />
            <StatCard
              label="Total Students"
              value={overview?.totalStudents ?? 0}
              foot={`${overview?.activeStudents ?? 0} active • ${overview?.inactiveStudents ?? 0} inactive`}
              icon={GraduationCap}
            />
            <StatCard
              label="Unread Staff Messages"
              value={unreadMessages || overview?.unreadStaffMessages || 0}
              foot={<Link to="/messages" style={{ color: 'var(--primary)', fontWeight: 600 }}>Open Staff Inbox →</Link>}
              icon={MessageSquare}
              accent="#7c3aed"
              accentBg="#f5f3ff"
            />
          </div>

          <div className="grid-asymmetric">
            <div className="card gsap-stagger-card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Recent User Governance Logs</h3>
                  <p className="card__subtitle">Latest Student, Staff, and Admin directory updates</p>
                </div>
                <Link to="/admin/users" className="btn btn--ghost btn--sm">
                  Directory <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>ID / Roll</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentUsers.map((u) => (
                      <tr key={u._id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{u.name}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{u.email}</div>
                        </td>
                        <td>{u.role}</td>
                        <td className="tabular-nums">{u.employeeId || u.rollNumber || '—'}</td>
                        <td>
                          <StatusPill status={u.isActive ? 'Verified' : 'Inactive'} label={u.isActive ? 'Active' : 'Inactive'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="card gsap-stagger-card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Upcoming Staff Meetings & MOM</h3>
                  <p className="card__subtitle">Admin ↔ Staff schedules & minutes</p>
                </div>
                <Link to="/meetings" className="btn btn--ghost btn--sm">
                  Meetings <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {upcomingMeetings.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No Staff meetings scheduled.</div>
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
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: 13.5 }}>{m.title}</strong>
                        <StatusPill status={m.mom?.momLocked ? 'Completed' : m.status} />
                      </div>
                      <div className="tabular-nums" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {new Date(m.scheduledAt).toLocaleString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {departmentStats.length > 0 && (
            <div className="card gsap-stagger-card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">Department Cohort Distribution</h3>
                  <p className="card__subtitle">Active student and faculty allocation across academic departments</p>
                </div>
              </div>
              <div className="card__body">
                <div className="grid-3">
                  {departmentStats.map((dept, idx) => (
                    <div
                      key={dept?._id ?? idx}
                      style={{ padding: 16, borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-primary)' }}
                    >
                      <div style={{ fontWeight: 700, fontSize: 14 }}>{dept?._id ?? 'General'}</div>
                      <div style={{ display: 'flex', gap: 16, marginTop: 10, fontSize: 13 }} className="tabular-nums">
                        <span><strong>{dept?.students ?? 0}</strong> Students</span>
                        <span><strong>{dept?.staff ?? 0}</strong> Faculty</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        /* STAFF & STUDENT OVERVIEW */
        <>
          <div key="member-stats-grid" className="grid-stats">
            <StatCard
              label={isStaff ? 'My Classrooms' : 'Enrolled Classrooms'}
              value={safeClassrooms.length}
              foot={isStaff ? 'Subject classrooms & codes' : `${safeTodoItems.filter((i) => i.todoBucket === 'Assigned').length} To-Do assigned`}
              icon={School}
            />
            <StatCard
              label="Project Groups"
              value={safeGroups.length}
              foot={pendingGroupsCount > 0 ? `${pendingGroupsCount} pending verification` : 'All groups synced'}
              icon={FolderKanban}
              accent="#0891b2"
              accentBg="#f0f9ff"
            />
            <StatCard
              label="Active Problem Statements"
              value={safeTasks.filter((t) => ['Active', 'Approved'].includes(t?.proposalStatus)).length}
              foot={`${pendingProposalsCount} proposal(s) in review`}
              icon={ClipboardList}
              accent="#059669"
              accentBg="#ecfdf5"
            />
            <StatCard
              label="Submission Ratio"
              value={ratioPercent}
              suffix="%"
              foot={`${submittedCount} / ${totalCount} submitted • ${evaluatedCount} graded`}
              icon={FileCheck2}
              accent="#d97706"
              accentBg="#fffbeb"
            />
          </div>

          {/* Staff Classroom & Guided Groups Summary */}
          {isStaff && (
            <div className="card gsap-stagger-card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">My Classrooms & Guided Project Groups</h3>
                  <p className="card__subtitle">
                    Classrooms you created and project groups where students selected you as Faculty Guide
                  </p>
                </div>
                <Link to="/classroom" className="btn btn--secondary btn--sm">
                  Open Classrooms <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="card__body grid-2">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    Active Classrooms ({safeClassrooms.length})
                  </div>
                  {safeClassrooms.length === 0 ? (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No classrooms created yet.</span>
                  ) : (
                    safeClassrooms.map((c) => (
                      <Link
                        key={c._id}
                        to={`/classroom/${c._id}`}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'var(--bg-primary)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{c.subjectName}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {c.section} • {c.enrolledStudents?.length ?? 0} students
                          </div>
                        </div>
                        <span className="status-pill status-pill--indigo tabular-nums">Code: {c.joiningCode}</span>
                      </Link>
                    ))
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    Guided Project Groups ({safeGroups.length})
                  </div>
                  {safeGroups.length === 0 ? (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>No groups have selected you as guide yet.</span>
                  ) : (
                    safeGroups.map((g) => (
                      <Link
                        key={g._id}
                        to={`/groups/${g._id}`}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'var(--bg-primary)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{g.name}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {g.groupCode} • Lead: {g.leader?.name}
                          </div>
                        </div>
                        <StatusPill status={g.status} />
                      </Link>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Student Enrolled Classrooms & Project Group Highlight */}
          {isStudent && (
            <div className="card gsap-stagger-card">
              <div className="card__header">
                <div>
                  <h3 className="card__title">My Enrolled Classrooms & Project Group</h3>
                  <p className="card__subtitle">
                    Quick access to your classes, To-Do assessments, Internal Guide, and group workspace
                  </p>
                </div>
                <Link to="/todo" className="btn btn--secondary btn--sm">
                  Open To-Do <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="card__body grid-2">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    Enrolled Classrooms ({safeClassrooms.length})
                  </div>
                  {safeClassrooms.length === 0 ? (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Join a classroom using your teacher's joining code.</span>
                  ) : (
                    safeClassrooms.map((c) => (
                      <Link
                        key={c._id}
                        to={`/classroom/${c._id}`}
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          border: '1px solid var(--border)',
                          background: 'var(--bg-primary)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{c.subjectName}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            {c.section} • Teacher: {c.teacher?.name}
                          </div>
                        </div>
                        <ArrowUpRight size={15} color="#4f46e5" />
                      </Link>
                    ))
                  )}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)' }}>
                    My Project Group(s) ({safeGroups.length})
                  </div>
                  {safeGroups.length === 0 ? (
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Create a project group and select your Faculty Guide.</span>
                  ) : (
                    safeGroups.slice(0, 2).map((g) => (
                      <div
                        key={g._id}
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
                          <strong>{g.name}</strong>
                          <StatusPill status={g.status} />
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          Guide: <strong>{g.mentor?.name || 'Unselected'}</strong> • Lead: {g.leader?.name}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="tabular-nums" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{g.groupCode}</span>
                          <Link to={`/groups/${g._id}`} className="btn btn--primary btn--sm">
                            PROCEED
                          </Link>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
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
                  <h3 className="card__title">Upcoming Meetings & Invitation Links</h3>
                  <p className="card__subtitle">RSVP status, invitation links & minutes</p>
                </div>
                <Link to="/meetings" className="btn btn--ghost btn--sm">
                  Calendar <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="card__body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {upcomingMeetings.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No meetings scheduled.</div>
                ) : (
                  upcomingMeetings.map((m) => {
                    const joinUrl = extractMeetingUrl(m?.venueOrLink);
                    return (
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
                          {m?.subject ? ` • ${m.subject}` : ''}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{m?.venueOrLink ?? '—'}</span>
                          {joinUrl && (
                            <a href={joinUrl} target="_blank" rel="noreferrer" className="btn btn--primary btn--sm">
                              <ExternalLink size={12} /> Join
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
