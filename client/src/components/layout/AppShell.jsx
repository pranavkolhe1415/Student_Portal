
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
  MessageSquare,
  School,
  CheckSquare,
  Activity,
} from 'lucide-react';

import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';
import { api } from '../../services/api';
import { NotificationDrawer } from './NotificationDrawer';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['Admin', 'Staff', 'Student'] },
  { to: '/admin/users', label: 'Users & Mapping', icon: Users, roles: ['Admin'] },
  { to: '/classroom', label: 'Classroom', icon: School, roles: ['Staff'] },
  { to: '/classroom', label: 'Enrolled Classrooms', icon: School, roles: ['Student'] },
  { to: '/todo', label: 'To-Do', icon: CheckSquare, roles: ['Student'] },
  { to: '/my-activity', label: 'My Activity', icon: Activity, roles: ['Student'] },
  { to: '/groups', label: 'Project Groups', icon: FolderKanban, roles: ['Staff', 'Student'] },
  { to: '/tasks', label: 'Problem Statements', icon: ClipboardList, roles: ['Staff', 'Student'] },
  { to: '/submissions', label: 'Submissions & Grades', icon: FileCheck2, roles: ['Staff', 'Student'] },
  { to: '/messages', label: 'Messages', icon: MessageSquare, roles: ['Admin', 'Staff'], showUnreadBadge: true },
  { to: '/meetings', label: 'Meetings & MOM', icon: CalendarClock, roles: ['Admin', 'Staff', 'Student'] },
];

const PAGE_META = {
  '/': {
    title: 'Executive Workspace',
    subtitle: 'Role-scoped academic governance & collaboration pulse',
  },
  '/admin/users': {
    title: 'User Governance & Mentor Mapping',
    subtitle: 'Manage Student, Staff & Admin directories, CSV imports & cohorts',
  },
  '/classroom': {
    title: 'Classroom & Study Materials',
    subtitle: 'Subject classrooms, joining codes, announcements & assessments',
  },
  '/todo': {
    title: 'Student To-Do Hub',
    subtitle: 'Track Assigned, Missing, and Done assessments across enrolled classrooms',
  },
  '/my-activity': {
    title: 'My Activity',
    subtitle: 'Your assessments, project submissions & meetings in one timeline',
  },
  '/groups': {
    title: 'Project Groups & Guides',
    subtitle: 'Student-formed teams, unique group codes & faculty guide verification',
  },
  '/tasks': {
    title: 'Dual-Path Problem Statements',
    subtitle: 'Teacher-assigned briefs & student-proposed capstone tracks',
  },
  '/submissions': {
    title: 'Deliverables & Evaluation',
    subtitle: 'Versioned submissions, live ratios & Reason-Lock grading',
  },
  '/messages': {
    title: 'Admin ↔ Staff Messaging',
    subtitle: 'Email-structured real-time threads, live presence & read receipts',
  },
  '/meetings': {
    title: 'Meetings & Collaborative MOM',
    subtitle: 'Schedules, invitation links, reschedule loops & locked MOM records',
  },
};

function getInitials(name = '') {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { addToast } = useToast();
  const socketCtx = useSocket();

  const socket = socketCtx?.socket;
  const unreadMessages = socketCtx?.unreadMessages ?? 0;
  const emitChatInactive = socketCtx?.emitChatInactive;

  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (
      !location.pathname.startsWith('/messages') &&
      typeof emitChatInactive === 'function'
    ) {
      emitChatInactive();
    }
  }, [location.pathname, emitChatInactive]);

  const fetchNotifications = useCallback(async () => {
    try {
      const data = await api.get('/notifications');

      setNotifications(
        Array.isArray(data?.notifications)
          ? data.notifications
          : []
      );

      setUnreadCount(data?.unreadCount ?? 0);
    } catch (_err) {
      // Silent background polling.
    }
  }, []);

  useEffect(() => {
    fetchNotifications();

    const timer = setInterval(fetchNotifications, 15000);

    return () => clearInterval(timer);
  }, [fetchNotifications]);

  useEffect(() => {
    if (!socket) return;

    const onNewNotif = () => fetchNotifications();

    socket.on('notification:new', onNewNotif);

    return () => socket.off('notification:new', onNewNotif);
  }, [socket, fetchNotifications]);

  async function handleMarkRead(id) {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch (err) {
      addToast(
        err?.message || 'Failed to mark notification read.',
        'error'
      );
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.patch('/notifications/read-all');
      fetchNotifications();

      addToast('All notifications marked as read.', 'success');
    } catch (err) {
      addToast(
        err?.message || 'Failed to mark notifications read.',
        'error'
      );
    }
  }

  const visibleLinks = NAV_ITEMS.filter(
    (item) =>
      Boolean(user?.role) &&
      item.roles.includes(user.role)
  );

  const matchedMetaKey =
    Object.keys(PAGE_META).find(
      (key) =>
        key !== '/' &&
        location.pathname.startsWith(key)
    ) || '/';

  const meta = PAGE_META[matchedMetaKey] || PAGE_META['/'];

  const roleClass =
    user?.role === 'Admin'
      ? 'role-badge--admin'
      : user?.role === 'Staff'
      ? 'role-badge--staff'
      : 'role-badge--student';

  return (
    <div className="app-shell">
      <aside
        className={`sidebar ${
          collapsed ? 'sidebar--collapsed' : ''
        } ${mobileOpen ? 'sidebar--mobile-open' : ''}`}
      >
        <div className="sidebar__brand">
          <div className="sidebar__logo">
            <div className="sidebar__logo-mark">
              <GraduationCap size={19} />
            </div>

            <div className="sidebar__logo-text">
              <span className="sidebar__logo-title">
                Student Portal
              </span>

              <span className="sidebar__logo-sub">
                Enterprise Edition
              </span>
            </div>
          </div>

          <button
            type="button"
            className="sidebar__collapse-btn"
            onClick={() => setCollapsed((value) => !value)}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
          >
            {collapsed
              ? <PanelLeftOpen size={15} />
              : <PanelLeftClose size={15} />}
          </button>
        </div>

        <nav className="sidebar__nav">
          <div className="sidebar__section-label">
            Navigation
          </div>

          {visibleLinks.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={`${item.to}-${item.label}`}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `sidebar__link ${
                    isActive ? 'sidebar__link--active' : ''
                  }`
                }
                title={collapsed ? item.label : undefined}
              >
                <Icon
                  size={18}
                  style={{ flexShrink: 0 }}
                />

                <span
                  className="sidebar__link-text"
                  style={{ flex: 1 }}
                >
                  {item.label}
                </span>

                {item.showUnreadBadge && unreadMessages > 0 && (
                  <span
                    className="tabular-nums"
                    style={{
                      minWidth: 20,
                      height: 20,
                      padding: '0 6px',
                      borderRadius: 999,
                      background: '#4f46e5',
                      color: '#fff',
                      fontSize: 11,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {unreadMessages > 99 ? '99+' : unreadMessages}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar__footer">
          <div
            className="avatar"
            style={{
              background: user?.avatarColor || '#4f46e5',
            }}
          >
            {getInitials(user?.name)}
          </div>

          <div className="sidebar__user-meta">
            <div className="sidebar__user-name">
              {user?.name}
            </div>

            <div className="sidebar__user-dept">
              {user?.department}
            </div>
          </div>

          <button
            type="button"
            className="icon-btn"
            style={{
              width: 32,
              height: 32,
              flexShrink: 0,
            }}
            onClick={() => {
              if (typeof emitChatInactive === 'function') {
                emitChatInactive();
              }

              logout();
            }}
            title="Sign out"
            aria-label="Sign out"
          >
            <LogOut size={15} />
          </button>
        </div>
      </aside>

      <div
        className={`main-viewport ${
          collapsed ? 'main-viewport--expanded' : ''
        }`}
      >
        <header className="topbar">
          <div className="topbar__left">
            <button
              type="button"
              className="topbar__mobile-menu"
              onClick={() => setMobileOpen((value) => !value)}
              aria-label="Toggle mobile menu"
            >
              <Menu size={18} />
            </button>

            <div className="topbar__breadcrumb">
              <h1 className="topbar__title">
                {meta.title}
              </h1>

              <span className="topbar__subtitle">
                {meta.subtitle}
              </span>
            </div>
          </div>

          <div className="topbar__right">
            <span className={`role-badge ${roleClass}`}>
              <span>{user?.role}</span>
              <span>• {user?.name}</span>

              {user?.role === 'Student' && user?.rollNumber && (
                <span className="tabular-nums">
                  • {user.rollNumber}
                </span>
              )}

              {user?.role !== 'Student' && user?.employeeId && (
                <span className="tabular-nums">
                  • {user.employeeId}
                </span>
              )}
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
                <span className="icon-btn__badge pulse-dot">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="workspace">
          {children}
        </main>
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
