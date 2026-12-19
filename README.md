# Student Portal — Academic Governance & Project Collaboration Platform

A full-stack MERN (`MongoDB`, `Express.js`, `React.js`, `Node.js`) academic management and project collaboration platform supporting **Admin**, **Staff (Faculty)**, and **Student** workflows, enhanced with a unified **My Activity** student timeline (`feature/student-portal-improvements`).

- **Application Source Repository:** https://github.com/pranavkolhe1415/Student_Portal (PR [#1](https://github.com/pranavkolhe1415/Student_Portal/pull/1))
- **Assessment Submission Hub:** https://github.com/pranavkolhe1415/frigga-software-developer-intern-challenge

---

## 1. Problem Statement

Academic workflows inside institutions are frequently fragmented across separate pages and tools—assessments live inside classrooms, project deliverables reside in group submission trackers, and mentor reviews are scheduled in standalone meeting modules. Students must visit multiple sections to answer basic planning questions: *What is overdue? What is due next? What have I already completed?*

The **My Activity** feature solves this by aggregating each student's authorized **Assessments**, **Project Submissions**, and **Meetings** into a single chronological, status-classified, filterable timeline with direct links to existing workflows.

---

## 2. Project Overview

Student Portal provides role-scoped workspaces for institutional administration, faculty supervision, and student collaboration:

- **Classrooms & Assessments:** Joining codes, study material attachments, announcements, class comments, private comments, and graded assessment submissions.
- **Project Groups & Dual-Path Problem Statements:** Student-formed teams, invite acceptance, faculty verification, teacher-assigned briefs, student-proposed tracks, and optional AI task analysis (`aiService.js` with deterministic fallback).
- **Deliverables & Reason-Locked Evaluation:** Versioned file uploads (local Multer or AWS S3), live submission ratios, marks/feedback, and reason-locked evaluation unlocking.
- **Meetings & Collaborative MOM:** Conflict checking, invitation links, student RSVP / reschedule request loops, discussion points, action items, and locked Minutes of Meeting (MOM).
- **Real-Time Messaging & Notifications:** Socket.IO presence and Admin ↔ Staff message threads, plus role-scoped in-app notifications.
- **My Activity (New Student Feature):** Unified student timeline at `/my-activity` backed by `GET /api/student/timeline`.

---

## 3. User Roles & Capabilities

| Role | Primary Capabilities |
|---|---|
| **Admin** | Manage user accounts (`create`, `edit`, `activate/deactivate`, `delete`), bulk-import users via CSV, map Staff mentors to Students, view governance metrics, message Staff, and schedule/manage meetings. |
| **Staff (Faculty)** | Create classrooms, post announcements and assessments, grade assessment submissions, verify project groups, create/review problem statements, evaluate versioned deliverables, message Admins, and host meetings / lock MOM. |
| **Student** | Join classrooms by code, view To-Do items and **My Activity** timeline, submit assessments, form/join project groups, propose problem statements, upload versioned deliverables, RSVP/request reschedule on meetings, and view authorized grades/MOM. |

---

## 4. My Activity Feature

Implemented on branch `feature/student-portal-improvements` (PR [#1](https://github.com/pranavkolhe1415/Student_Portal/pull/1)):

- **Student-Only Access:** Placed immediately after **To-Do** in the Student sidebar (`client/src/components/layout/AppShell.jsx`) and guarded by `ProtectedRoute roles={['Student']}` in `client/src/App.jsx` and `protect, authorize('Student')` in `server/routes/studentRoutes.js`. Admin and Staff navigation remains unchanged.
- **Unified Data Sources:** Aggregates `Assessment` + `AssessmentSubmission` (for enrolled classrooms), `Submission` + `Task` + `Group` (direct or member-group submissions), and `Meeting` (`STAFF_STUDENT` meetings where the student is an attendee) without introducing a new database model.
- **Deterministic Business Rules (`server/services/timelineService.js`):**
  - **Assessments:** `Turned In` and `Graded` → `Completed`; incomplete past `dueDate` → `Overdue`; future incomplete → `Upcoming`.
  - **Project Submissions:** `Submitted`, `Late Submitted`, and `Evaluated` → `Completed`; `Pending` or `Non-Submitted` past `deadline` with no uploaded versions → `Overdue`; future incomplete → `Upcoming`.
  - **Meetings:** `Completed` status or locked MOM (`mom.momLocked === true`) → `Completed`; future scheduled → `Upcoming`; past scheduled → `Past` (never `Overdue`); `Cancelled` → `Cancelled`.
- **Filtering, Grouping & Pagination:** Server-side `status` (`All`, `Upcoming`, `Overdue`, `Completed`), `type` (`All`, `Assessment`, `Submission`, `Meeting`), `limit` (1–50), and Base64URL cursor pagination (`nextCursor`, `hasMore`). `All` includes every status (`Overdue`, `Upcoming`, `Completed`, `Past`, `Cancelled`). Frontend groups rendered items by `activityAt` calendar date and links each card to `/assessments/:id`, `/submissions`, or `/meetings`.

For architectural decisions, privacy rules, and API contracts, see [docs/TECHNICAL_ASSESSMENT.md](docs/TECHNICAL_ASSESSMENT.md) and [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md). Additional QA, deployment, and interview preparation resources are in [docs/TESTING_REPORT.md](docs/TESTING_REPORT.md), [docs/MANUAL_TEST_CASES.md](docs/MANUAL_TEST_CASES.md), [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md), [docs/INTERVIEW_PREPARATION.md](docs/INTERVIEW_PREPARATION.md), and [docs/SUBMISSION_CHECKLIST.md](docs/SUBMISSION_CHECKLIST.md).

---

## 5. Technology Stack

- **Frontend:** React 18 (`^18.3.1`), React Router DOM (`^6.28.1`), Vite (`^6.0.7`), Lucide React (`^0.474.0`), GSAP (`^3.12.7`), Framer Motion (`^11.15.0`), Socket.IO Client (`^4.8.4`), Vanilla CSS3 (`variables.css`, `layout.css`, `components.css`, `animations.css`).
- **Backend:** Node.js, Express.js (`^4.21.2`), Mongoose (`^8.9.5`), JSON Web Tokens (`jsonwebtoken ^9.0.2`), `bcryptjs` (`^2.4.3`), `multer` (`^1.4.5-lts.1`), `csv-parse` (`^5.6.0`), `cors`, `morgan`, `dotenv`, Socket.IO (`^4.8.4`), `@aws-sdk/client-s3` (`^3.700.0`).
- **Database:** MongoDB (external local `mongod` or MongoDB Atlas via `MONGO_URI`).
- **Testing:** Node.js built-in test runner (`node --test`).

---

## 6. Architecture Overview

```text
React SPA (Vite) ──(/api, /uploads, /socket.io)──▶ Express.js + Socket.IO Server
                                                          │
                       ┌──────────────────────────────────┼──────────────────────────────────┐
                       ▼                                  ▼                                  ▼
             Auth & RBAC Middleware             Domain Controllers & Services        Mongoose ODM (11 Models)
          (JWT + Inactivity Policy)          (timelineService, aiService, storage)       │
                                                                                         ▼
                                                                                     MongoDB
```

---

## 7. Folder Structure

```text
Student_Portal/
├── package.json                  # Root workspace helper scripts
├── docker-compose.yml            # Container setup (mongo, server, client)
├── .env.example                  # Root environment variable template
├── docs/
│   ├── TECHNICAL_ASSESSMENT.md   # Architecture, API design, privacy & limitations
│   ├── API_DOCUMENTATION.md      # Implemented REST endpoints, params & errors
│   ├── CODE0_DEVELOPMENT_LOG.md  # Honest log of Code0-assisted activities
│   ├── TESTING_REPORT.md         # Automated tests, build, API & browser checks
│   ├── MANUAL_TEST_CASES.md      # Executed & non-executed QA test matrix
│   ├── DEPLOYMENT_GUIDE.md       # Deployment readiness review & cloud/Docker guide
│   ├── INTERVIEW_PREPARATION.md  # Architecture walkthrough & technical Q&A
│   ├── SUBMISSION_CHECKLIST.md   # Final Frigga Cloud Labs verification checklist
│   └── screenshots/              # Verified application & PR screenshots
├── client/
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx               # Route definitions & ProtectedRoute RBAC
│       ├── components/
│       │   ├── common/           # AnimatedModal, DragDropUpload, EmptyState, ErrorBoundary, InteractiveCalendar, StatCard, StatusPill
│       │   ├── layout/           # AppShell, NotificationDrawer
│       │   └── workspace/        # EvaluationDrawer, MomWorkspaceModal, SubmissionModal
│       ├── context/              # AuthContext, SocketContext, ToastContext
│       ├── pages/                # AdminUsersPage, AssessmentDetailPage, ClassroomDetailPage, ClassroomPage,
│       │                         # DashboardPage, GroupWorkspacePage, GroupsPage, LoginPage, MeetingsPage,
│       │                         # MessagesPage, MyActivityPage, SubmissionsPage, TasksPage, TodoPage
│       ├── services/api.js       # Fetch & XHR upload wrapper with JWT header
│       └── styles/               # variables.css, layout.css, components.css, animations.css
└── server/
    ├── package.json
    ├── server.js                 # Express app, routes, health endpoint, startup seed guard
    ├── seed.js                   # Standalone/initial database seeder
    ├── socket.js                 # Socket.IO server & presence events
    ├── config/db.js              # Mongoose connection helper
    ├── middleware/               # auth.js, errorHandler.js, upload.js
    ├── models/                   # Assessment, AssessmentSubmission, Classroom, Group, Meeting,
    │                             # Message, MessageThread, Notification, Submission, Task, User
    ├── controllers/              # admin, auth, classroom, group, meeting, message,
    │                             # notification, student, submission, task
    ├── routes/                   # adminRoutes, authRoutes, classroomRoutes, groupRoutes, meetingRoutes,
    │                             # messageRoutes, notificationRoutes, studentRoutes, submissionRoutes, taskRoutes
    ├── services/                 # aiService.js, notificationService.js, storageService.js, timelineService.js
    └── tests/
        └── timelineService.test.js
```

---

## 8. MongoDB Integration

`server/config/db.js` connects to MongoDB via `mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/student_portal')` across **11 Mongoose models**:
`User`, `Classroom`, `Assessment`, `AssessmentSubmission`, `Group`, `Task`, `Submission`, `Meeting`, `MessageThread`, `Message`, and `Notification`.

On startup, `server/server.js` checks `User.countDocuments()` and runs `seedDatabase({ clearExisting: false })` only if the `users` collection is empty. Note: although `.env.example` documents `USE_MEMORY_DB`, `server/config/db.js` currently connects directly to an external MongoDB instance (`MONGO_URI`) and does not include `mongodb-memory-server`.

---

## 9. API Overview

| Prefix | Router | Auth / Roles | Key Endpoints |
|---|---|---|---|
| `/api/health` | `server.js` | Public | `GET /api/health` |
| `/api/auth` | `authRoutes.js` | Mixed (`protect`) | `POST /login`, `POST /logout`, `GET /me`, `GET /directory` |
| `/api/admin` | `adminRoutes.js` | `Admin` | `GET /overview`, CRUD `/users`, `POST /users/bulk-csv`, `POST /mentor-mapping` |
| `/api/classrooms` | `classroomRoutes.js` | `Staff`, `Student` | `GET/POST /`, `POST /join`, `GET /todo/list`, `GET /assessments/:assessmentId`, `POST /assessments/:assessmentId/submit`, `PATCH /submissions/:submissionId/grade` |
| `/api/groups` | `groupRoutes.js` | `Staff`, `Student` | `GET/POST /`, `GET /:id`, `POST /:id/submit`, `POST /:id/respond-invite`, `PATCH /:id/verify` |
| `/api/tasks` | `taskRoutes.js` | `Staff`, `Student` | `GET/POST /`, `PUT /:id`, `PATCH /:id/review`, `POST /:id/analyze` |
| `/api/submissions` | `submissionRoutes.js` | `Staff`, `Student` | `GET /`, `POST /:taskId/upload`, `PATCH /:id/evaluate`, `PATCH /:id/unlock` |
| `/api/meetings` | `meetingRoutes.js` | Authenticated | `GET /`, `GET /check-conflict`, `POST /`, `POST /:id/rsvp`, `PUT /:id/reschedule`, `PATCH /:id/reschedule/:requestId`, `PATCH/POST /:id/mom*` |
| `/api/messages` | `messageRoutes.js` | `Admin`, `Staff` | `GET /unread-count`, `GET/POST /threads`, `GET /threads/:threadId`, `POST /threads/:threadId/messages` |
| `/api/notifications` | `notificationRoutes.js` | Authenticated | `GET /`, `PATCH /read-all`, `PATCH /:id/read` |
| `/api/student` | `studentRoutes.js` | `Student` | `GET /timeline` |

---

## 10. Authentication & Authorization Overview

- **JWT Bearer Auth:** `POST /api/auth/login` issues a signed JWT (`signToken` in `server/middleware/auth.js`). Frontend stores it in `localStorage` (`spd_token`) and attaches `Authorization: Bearer <token>` in `client/src/services/api.js`.
- **Middleware Enforcement:** `protect` verifies the token, loads the user (`-password`), enforces account activity (`isActive`) and role-based inactivity deactivation (`>5` days for Students, `>10` days for Staff), isolates `assignedMentor` for non-Students, and updates `lastActiveAt` (throttled every 60s). `authorize(...roles)` enforces endpoint-level RBAC (`403` otherwise).
- **Frontend Route Guards:** `ProtectedRoute` in `client/src/App.jsx` redirects unauthenticated requests to `/login` and unauthorized roles to `/`.
- **Student Timeline Privacy:** `getStudentTimeline` derives `studentId` solely from `req.user._id`, queries only enrolled classrooms, member groups, and `STAFF_STUDENT` meetings where `attendees.user` matches, and projects only summary fields (excluding comments, file URLs, marks/feedback, attendee arrays, and unlocked MOM details).

---

## 11. Local Setup & Running Instructions

### Prerequisites
- Node.js (v18+ or v20+ with built-in `node:test`)
- npm
- Running MongoDB instance (local `mongod` on port `27017` or a MongoDB Atlas URI)

### Environment Variables
Create `server/.env` (never commit `.env` files) based on `server/.env.example`:

```env
PORT=5000
NODE_ENV=development
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=7d
MONGO_URI=mongodb://127.0.0.1:27017/student_portal_dev
STORAGE_PROVIDER=local
LOCAL_UPLOAD_DIR=uploads
MAX_FILE_SIZE_MB=25
AI_PROVIDER=fallback
OLLAMA_URL=http://localhost:11434
OLLAMA_MODEL=llama3.2
WHISPER_URL=http://localhost:9000/asr
CLIENT_URL=http://localhost:5173
```

> **Local Proxy Note:** Match `server/.env` `PORT` and `CLIENT_URL` with `client/vite.config.js` (`server.port` and `/api`, `/uploads`, `/socket.io` proxy targets).

### Install Dependencies
```bash
npm run install:all
```

### Backend Setup & Run
```bash
# Optional standalone seed (clears and re-seeds demo data; do not run against production data)
npm run seed

# Start backend with watch mode (from repo root)
npm run dev:server
```
Or directly from `server/`:
```bash
cd server
npm run dev    # or: npm start
```

### Frontend Setup & Run
```bash
# Start Vite dev server (from repo root)
npm run dev:client
```
Or directly from `client/`:
```bash
cd client
npm run dev
```

### Run Tests
```bash
cd server
npm test
# Or directly:
node --test tests/timelineService.test.js
```

### Production Build
```bash
npm run build:client
# Or directly from client/:
cd client
npm run build
```

---

## 12. Screenshots

Genuine screenshots captured from the running local application (`http://localhost:5174/`) using the seeded Student demo account (`student@portal.edu`) and the open GitHub Pull Request:

| Screen | Screenshot |
|---|---|
| Student Dashboard & Sidebar (`My Activity` after `To-Do`) | ![Student Dashboard](docs/screenshots/student-dashboard.png) |
| My Activity (`All` view with date grouping & cards) | ![My Activity All](docs/screenshots/my-activity-all.png) |
| My Activity (`Completed` filter active) | ![My Activity Completed Filter](docs/screenshots/my-activity-completed-filter.png) |
| GitHub Pull Request #1 (`feature/student-portal-improvements`) | ![GitHub PR #1](docs/screenshots/github-pr-1.png) |

---

## 13. AI Development Experience — Code0

**Code0** was used selectively in read-only exploration, specification, and feasibility analysis phases rather than autonomous code generation:

1. **Repository Discovery & Architecture Mapping:** Mapped the MERN routes, RBAC middleware, 11 Mongoose schemas, and frontend pages (`01-Product-Discovery/Student-Portal-Product-Discovery.md`).
2. **Product Opportunity & PRD Scoping:** Helped prioritize the Unified Student Activity Timeline among 10 improvement areas and draft functional/non-functional requirements (`02-Product-Prioritization/Product-Improvement-Backlog.md`, `03-Product-Requirements/Unified-Student-Activity-Timeline-PRD.md`).
3. **Schema & Privacy Constraint Review:** Verified student-scoping rules, field exclusions, and valid existing deep-link destinations (`05-Technical-Feasibility/Final-Technical-Specification.md`).
4. **Implementation Blueprint:** Produced the normalized item contract, status-mapping matrix, and cursor design used as reference for implementing `timelineService.js`, `studentController.js`, and `MyActivityPage.jsx`.

All backend/frontend code, unit tests (`server/tests/timelineService.test.js`), build/runtime checks, and documentation verification were independently authored, executed, and validated. See [docs/CODE0_DEVELOPMENT_LOG.md](docs/CODE0_DEVELOPMENT_LOG.md) for the full structured log.

---

## 14. Known Limitations

- **In-Memory Pagination Scalability:** `GET /api/student/timeline` currently fetches all privacy-scoped assessments, submissions, and meetings for the authenticated student, normalizes and sorts them in memory (`timelineService.buildTimeline`), and then applies cursor pagination. Database-level cross-collection cursor pagination is not yet implemented.
- **No Deep-Link Entity Routes for Submissions/Meetings:** Submission and Meeting timeline cards navigate to `/submissions` and `/meetings` respectively because dedicated `/submissions/:id` and `/meetings/:id` routes do not currently exist.
- **Date Grouping vs. Card Label:** Cards display `deadline || activityAt`, whereas date group headers group by `activityAt` (so an upcoming task created today with a future deadline groups under today's date).
- **Automated Test Scope:** Automated tests currently cover `server/services/timelineService.test.js` (27 unit tests). Controller/MongoDB integration tests and frontend component tests are not yet automated.
- **Mobile Topbar Wrapping:** At narrow mobile widths (`390px`), long topbar subtitles in `AppShell` can wrap within the fixed-height `.topbar` container.

---

## 15. Future Improvements

- Replace in-memory aggregation pagination with bounded/windowed database queries or indexed timeline projections if student record volume grows significantly.
- Add query-param/entity highlighting for `/submissions?taskId=...` and `/meetings?meetingId=...` so cards open directly to the selected record.
- Add automated Supertest + MongoDB integration tests for `/api/student/timeline` and RBAC across all routes, plus frontend unit/E2E tests.
- Group `Upcoming` and `Overdue` items by `deadline` (falling back to `activityAt` for `Completed`/`Past`/`Cancelled`) if user testing prefers deadline-date headings.
- Make `.topbar` `min-height: var(--header-height)` on small viewports to prevent subtitle wrapping overlap.
