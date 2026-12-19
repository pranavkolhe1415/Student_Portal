
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';

import { AppShell } from './components/layout/AppShell';
import { ErrorBoundary } from './components/common/ErrorBoundary';

import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupWorkspacePage } from './pages/GroupWorkspacePage';
import { TasksPage } from './pages/TasksPage';
import { SubmissionsPage } from './pages/SubmissionsPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { MessagesPage } from './pages/MessagesPage';
import { ClassroomPage } from './pages/ClassroomPage';
import { ClassroomDetailPage } from './pages/ClassroomDetailPage';
import { TodoPage } from './pages/TodoPage';
import { AssessmentDetailPage } from './pages/AssessmentDetailPage';
import { MyActivityPage } from './pages/MyActivityPage';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
        }}
      >
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <AppShell>{children}</AppShell>;
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <SocketProvider>
          <ErrorBoundary>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login"
                  element={<LoginPage />}
                />

                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin/users"
                  element={
                    <ProtectedRoute roles={['Admin']}>
                      <AdminUsersPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/messages"
                  element={
                    <ProtectedRoute roles={['Admin', 'Staff']}>
                      <MessagesPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/classroom"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <ClassroomPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/classroom/:id"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <ClassroomDetailPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/todo"
                  element={
                    <ProtectedRoute roles={['Student']}>
                      <TodoPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/my-activity"
                  element={
                    <ProtectedRoute roles={['Student']}>
                      <MyActivityPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/assessments/:assessmentId"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <AssessmentDetailPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/groups"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <GroupsPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/groups/:id"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <GroupWorkspacePage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/tasks"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <TasksPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/submissions"
                  element={
                    <ProtectedRoute roles={['Staff', 'Student']}>
                      <SubmissionsPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/meetings"
                  element={
                    <ProtectedRoute>
                      <MeetingsPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="*"
                  element={<Navigate to="/" replace />}
                />
              </Routes>
            </BrowserRouter>
          </ErrorBoundary>
        </SocketProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
