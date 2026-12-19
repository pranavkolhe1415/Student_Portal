# API Documentation — Student Portal

Base URL (local development): `http://localhost:5000/api` (or configured `PORT` in `server/.env`; Vite dev proxy forwards `/api` to the backend).  
All protected endpoints require `Authorization: Bearer <jwt_token>`.  
Global error responses are normalized by `server/middleware/errorHandler.js` (`400` validation/cast/upload errors, `401` missing/invalid token, `403` role/inactivity/ownership denial, `404` missing route/entity, `409` duplicate key, `500` server error).

---

## 1. System & Health

### `GET /api/health`
- **Auth:** Public
- **Response (`200 OK`):**
  ```json
  {
    "status": "ok",
    "service": "Student Portal Development API",
    "timestamp": "2026-12-19T20:11:39.439Z"
  }
  ```

---

## 2. Authentication & Directory (`/api/auth`)

### `POST /api/auth/login`
- **Auth:** Public
- **Request Body:** `{ "email": "string", "password": "string" }`
- **Response (`200 OK`):** `{ "token": "<jwt>", "user": { "_id": "...", "name": "...", "email": "...", "role": "Admin|Staff|Student", ... } }` (password omitted; `assignedMentor` nulled for non-Students).
- **Errors:**
  - `400`: `Email and password are required.`
  - `401`: `Invalid email or password.`
  - `403`: Account deactivated or blocked by inactivity policy (`>5` days Student, `>10` days Staff).

### `POST /api/auth/logout`
- **Auth:** `protect` (Any active authenticated role)
- **Response (`200 OK`):** `{ "message": "Signed out cleanly." }`

### `GET /api/auth/me`
- **Auth:** `protect`
- **Response (`200 OK`):** `{ "user": { ... } }`

### `GET /api/auth/directory`
- **Auth:** `protect`
- **Query Params:** `role` (optional), `department` (optional)
- **Role Scoping:**
  - `Admin`: active user directory
  - `Staff`: students in their classrooms, guided groups, or assigned mentees (returns `users: []` when `role=Staff`)
  - `Student`: Faculty Guide list or same-department Student peers

---

## 3. Student Timeline — My Activity (`/api/student`)

### `GET /api/student/timeline`
- **Auth:** `protect`, `authorize('Student')`
- **Query Parameters:**
  - `status` (optional, default `All`): `All | Upcoming | Overdue | Completed`
  - `type` (optional, default `All`): `All | Assessment | Submission | Meeting`
  - `limit` (optional, default `20`): integer `1`–`50`
  - `cursor` (optional): opaque Base64URL string (`<= 2048` chars) from `nextCursor`
- **Response (`200 OK`):**
  ```json
  {
    "items": [
      {
        "id": "submission:676...",
        "type": "Submission",
        "title": "Self-Healing Raft Log Compaction Visualizer",
        "description": "",
        "status": "Upcoming",
        "deadline": "2027-01-02T14:22:00.000Z",
        "activityAt": "2026-12-19T14:22:00.000Z",
        "link": "/submissions",
        "metadata": {
          "mode": "Group",
          "groupName": "Apex Distributed Systems"
        }
      }
    ],
    "hasMore": false,
    "nextCursor": null
  }
  ```
- **Statuses Returned in `items`:** `Upcoming`, `Overdue`, `Completed`, `Past` (past scheduled meetings), `Cancelled` (cancelled meetings). `All` returns every status; filtering by `Upcoming`, `Overdue`, or `Completed` matches only that status.
- **Errors:**
  - `400`: `Invalid status filter.` / `Invalid activity type filter.` / `Limit must be an integer between 1 and 50.` / `Invalid cursor.` / `Invalid timeline cursor.`
  - `401`: `Authentication required. Please sign in.` or `Invalid or expired session token.`
  - `403`: `Access denied. Required role: Student.` (returned for `Admin` and `Staff`)

---

## 4. Admin Governance (`/api/admin`)
All routes require `protect` + `authorize('Admin')`.

| Method | Path | Purpose | Key Params / Body | Response / Notes |
|---|---|---|---|---|
| `GET` | `/api/admin/overview` | Institutional counts & recent users | — | `200 { overview }` |
| `GET` | `/api/admin/users` | Search/filter user directory | Query: `q`, `role`, `department`, `batch`, `isActive` | `200 { users }` |
| `POST` | `/api/admin/users` | Create single user | Body: `name`, `email`, `role`, `department`, `password`/`initialPassword` (`>= 6` chars), optional role fields | `201 { user }` / `400` / `409` |
| `PUT` | `/api/admin/users/:id` | Update user profile | Body: editable user fields | `200 { user }` / `404` |
| `PATCH` | `/api/admin/users/:id/toggle-active` | Activate/deactivate user | — | `200 { user }` / `404` |
| `DELETE` | `/api/admin/users/:id` | Delete user account | — | `200 { message }` / `404` |
| `POST` | `/api/admin/users/bulk-csv` | Bulk-import users via CSV | Multipart `file` | `201` / `400` |
| `POST` | `/api/admin/mentor-mapping` | Assign Staff mentor to Students | Body: mentor & student IDs | `200` / `400` |

---

## 5. Classrooms & Assessments (`/api/classrooms`)
Requires `protect` + `authorize('Staff', 'Student')`.

| Method | Path | Roles | Purpose | Key Inputs / Errors |
|---|---|---|---|---|
| `GET` | `/api/classrooms` | Staff, Student | List owned (`Staff`) or enrolled (`Student`) classrooms | `200 { classrooms }` |
| `POST` | `/api/classrooms` | Staff | Create classroom with unique 6-char code | Body: `subjectName`, `section`, `description` → `201` / `400` |
| `POST` | `/api/classrooms/join` | Student | Join classroom & initialize `Assigned` trackers | Body: `joiningCode` → `200` / `400` / `404` |
| `GET` | `/api/classrooms/todo/list` | Student | Student To-Do assessments (`Assigned`, `Missing`, `Done`) | Query: `classroomId` → `200 { items, classrooms }` |
| `GET` | `/api/classrooms/:id` | Staff, Student | Classroom detail, announcements & assessments | `403` if not owner/enrolled; `404` if missing |
| `POST` | `/api/classrooms/:id/announcements` | Staff | Post announcement with up to 5 files | Multipart `attachments` |
| `POST` | `/api/classrooms/:id/assessments` | Staff | Create assessment (`title`, `dueDate`, `maxPoints`) | Multipart `attachments` |
| `GET` | `/api/classrooms/assessments/:assessmentId` | Staff, Student | Assessment detail + student's own submission or class roster | `403` if not classroom owner/enrolled |
| `POST` | `/api/classrooms/assessments/:assessmentId/comments` | Staff, Student | Add public class comment | `400` / `403` |
| `POST` | `/api/classrooms/assessments/:assessmentId/submit` | Student | Turn in up to 8 files | Multipart `files` |
| `POST` | `/api/classrooms/assessments/:assessmentId/private-comments` | Staff, Student | Add private comment | `403` / `404` |
| `PATCH` | `/api/classrooms/submissions/:submissionId/grade` | Staff | Grade an assessment submission | Body: `marks`, `feedback` |

---

## 6. Project Groups, Tasks & Submissions

### Groups (`/api/groups`, `Staff` & `Student`)
- `GET /api/groups` — List groups (`status` query filter; Students see leader/member/invited groups, Staff see mentored groups).
- `GET /api/groups/:id` — Group workspace (`403` unless group member or Faculty Guide).
- `POST /api/groups` — Create project group.
- `POST /api/groups/:id/submit` (`Student`) — Submit group for faculty verification.
- `POST /api/groups/:id/respond-invite` (`Student`) — Accept or decline group invite.
- `PATCH /api/groups/:id/verify` (`Staff`) — Verify or modify group.

### Problem Statements / Tasks (`/api/tasks`, `Staff` & `Student`)
- `GET /api/tasks` — Role-scoped list (`pathType`, `proposalStatus`, `mode`, `department`).
- `POST /api/tasks` — Create Staff-assigned brief (`Active`) or Student-proposed track (`Pending Review`), multipart `attachments` (max 5).
- `PUT /api/tasks/:id` — Update task.
- `PATCH /api/tasks/:id/review` (`Staff`) — Approve or request revision on student proposals.
- `POST /api/tasks/:id/analyze` — Run `aiService.analyzeProblemStatement` (Ollama or heuristic fallback).

### Deliverable Submissions (`/api/submissions`, `Staff` & `Student`)
- `GET /api/submissions` — Sync trackers and list scoped submissions + completion ratio `stats` (`taskId`, `status` filters).
- `POST /api/submissions/:taskId/upload` (`Student`) — Upload deliverable version (`files`, max 8; optional `notes`, `groupId`).
- `PATCH /api/submissions/:id/evaluate` (`Staff`) — Grade and lock evaluation.
- `PATCH /api/submissions/:id/unlock` (`Staff`) — Reason-locked evaluation unlock.

---

## 7. Meetings, Messaging & Notifications

### Meetings (`/api/meetings`, `protect`)
- `GET /api/meetings` — Role-scoped meetings (`ADMIN_STAFF` for Admin; hosted + attended for Staff; `STAFF_STUDENT` for Student) with MOM hidden until `momLocked === true`.
- `GET /api/meetings/check-conflict` (`Staff`, `Admin`) — Privacy-safe overlap check across non-cancelled meetings.
- `POST /api/meetings` (`Staff`, `Admin`) — Schedule meeting.
- `POST /api/meetings/:id/rsvp` (`Student`, `Staff`) — Respond / request reschedule.
- `PUT /api/meetings/:id/reschedule` (`Staff`, `Admin`) — Host reschedule.
- `PATCH /api/meetings/:id/reschedule/:requestId` (`Staff`, `Admin`) — Approve or reject reschedule request.
- `PATCH /api/meetings/:id/mom`, `POST /api/meetings/:id/mom/finalize`, `POST /api/meetings/:id/mom/unlock` (`Staff`, `Admin`) — Collaborative MOM editing and lock/unlock.

### Messaging (`/api/messages`, `Admin` & `Staff` only)
- `GET /api/messages/unread-count`
- `GET /api/messages/threads`, `POST /api/messages/threads`
- `GET /api/messages/threads/:threadId`, `POST /api/messages/threads/:threadId/messages`

### Notifications (`/api/notifications`, `protect`)
- `GET /api/notifications` — Latest 40 notifications + `unreadCount` for `req.user._id`
- `PATCH /api/notifications/read-all` — Mark all notifications read
- `PATCH /api/notifications/:id/read` — Mark single notification read
