import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  ClipboardList,
  FileCheck2,
  CalendarClock,
  Bell,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../services/api';
import { NotificationDrawer } from './NotificationDrawer';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['Admin', 'Staff', 'Student'] },
  { to: '/admin/users', label: 'Users & Mapping', icon: Users, roles: ['Admin'] },
  { to: '/groups', label: 'Project Groups', icon: FolderKanban, roles: ['Admin', 'Staff', 'Student'] },
  { to: '/tasks', label: 'Problem Statements', icon: ClipboardList, roles: ['Admin', 'Staff', 'Student'] },
  { to: '/submissions', label: 'Submissions & Grades', icon: FileCheck2, roles: ['Admin', 'Staff', 'Student'] },
  { to: '/meetings', label: 'Meetings & MOM', icon: CalendarClock, roles: ['Admin', 'Staff', 'Student'] },
];

const PAGE_META = {
  '/': { title: 'Executive Workspace', subtitle: 'Real-time academic governance & project pulse' },
  '/admin/users': { title: 'User Governance & Mentor Mapping', subtitle: 'Manage student/faculty directories, CSV imports & cohorts' },
  '/groups': { title: 'Group Verification Engine', subtitle: 'Self-organized teams, peer invites & faculty verification' },
  '/tasks': { title: 'Dual-Path Problem Statements', subtitle: 'Staff-assigned briefs & student-proposed capstone tracks' },
  '/submissions': { title: 'Deliverables & Strict Evaluation', subtitle: 'Versioned submissions, live ratios & Reason-Lock grading' },
  '/meetings': { title: 'Iterative Meetings & Collaborative MOM', subtitle: 'Schedules, student reschedule loops & locked meeting records' },
};

function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await api.get('/notifications');
      setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
      setUnreadCount(data?.unreadCount ?? 0);
    } catch (_err) {
      // silent background poll
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 15000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  async function handleMarkRead(id) {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch (err) {
      addToast(err?.message || 'Failed to mark notification read.', 'error');
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/read-all');
      fetchNotifications();
      addToast('All notifications marked as read.', 'success');
    } catch (err) {
      addToast(err?.message || 'Failed to mark notifications read.', 'error');
    }
  }

  const visibleLinks = NAV_ITEMS.filter((item) => Boolean(user?.role) && item.roles.includes(user.role));
  const meta = PAGE_META[location.pathname] || PAGE_META['/'];
  const roleClass =
    user?.role === 'Admin'
      ? 'role-badge--admin'
      : user?.role === 'Staff'
      ? 'role-badge--staff'
      : 'role-badge--student';

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${mobileOpen ? 'sidebar--mobile-open' : ''}`}>
        <div className="sidebar__brand">
          <div className="sidebar__logo">
            <div className="sidebar__logo-mark">
              <GraduationCap size={19} />
            </div>
            <div className="sidebar__logo-text">
              <span className="sidebar__logo-title">Student Portal</span>
              <span className="sidebar__logo-sub">Enterprise Edition</span>
            </div>
          </div>
          <button
            type="button"
            className="sidebar__collapse-btn"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        </div>

        <nav className="sidebar__nav">
          <div className="sidebar__section-label">Navigation</div>
          {visibleLinks.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `sidebar__link ${isActive ? 'sidebar__link--active' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={18} style={{ flexShrink: 0 }} />
                <span className="sidebar__link-text">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div className="avatar" style={{ background: user?.avatarColor || '#4f46e5' }}>
            {getInitials(user?.name)}
          </div>
          <div className="sidebar__user-meta">
            <div className="sidebar__user-name">{user?.name}</div>
            <div className="sidebar__user-dept">{user?.department}</div>
          </div>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 32, height: 32, flexShrink: 0 }}
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      <div className={`main-viewport ${collapsed ? 'main-viewport--expanded' : ''}`}>
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="topbar__mobile-menu"
              onClick={() => setMobileOpen((m) => !m)}
              aria-label="Toggle mobile menu"
            >
              <Menu size={18} />
            </button>
            <div className="topbar__breadcrumb">
              <h1 className="topbar__title">{meta.title}</h1>
              <span className="topbar__subtitle">{meta.subtitle}</span>
            </div>
          </div>

          <div className="topbar__right">
            <span className={`role-badge ${roleClass}`}>
              <span>{user?.role}</span>
              {user?.rollNumber && <span className="tabular-nums">• {user.rollNumber}</span>}
              {user?.employeeId && <span className="tabular-nums">• {user.employeeId}</span>}
            </span>

            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                fetchNotifications();
                setDrawerOpen(true);
              }}
              aria-label="Open notifications"
            >
              <Bell size={18} />
              {unreadCount > 0 && (
                <span className="icon-btn__badge pulse-dot">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </button>
          </div>
        </header>

        <main className="workspace">{children}</main>
      </div>

      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        notifications={notifications}
        onMarkRead={handleMarkRead}
        onMarkAllRead={handleMarkAllRead}
      />
    </div>
  );
}
