# Technical Assessment — Unified Student Activity Timeline ("My Activity")

**Project:** Student Portal  
**Feature Branch:** `feature/student-portal-improvements`  
**Pull Request:** [#1 — feat: Add Unified Student Activity Timeline](https://github.com/pranavkolhe1415/Student_Portal/pull/1)  
**Assessment Target:** Frigga Cloud Labs — Software Developer Intern  

---

## 1. Problem Statement

Within the Student Portal, academic responsibilities live across separate modules:
- **Assessments** inside enrolled classrooms (`/classroom/:id`, `/todo`, `/assessments/:assessmentId`)
- **Project Submissions** tied to individual or group tasks (`/submissions`)
- **Meetings & MOM** for faculty-student reviews (`/meetings`)

Students had no single chronological feed showing what is overdue, what is upcoming, and what has been completed across all three workflows.

---

## 2. Requirements Summary

### Functional Requirements
1. **Role Isolation:** Accessible only to authenticated `Student` accounts (`/my-activity` in frontend, `GET /api/student/timeline` in backend).
2. **Sidebar Placement:** Placed immediately after `To-Do` in the Student navigation without altering `Admin` or `Staff` menus.
3. **Unified Aggregation:** Normalize Assessments, Project Submissions, and `STAFF_STUDENT` Meetings into one consistent item contract.
4. **Status & Type Filtering:** Support status filters (`All`, `Upcoming`, `Overdue`, `Completed`) and type filters (`All`, `Assessment`, `Submission`, `Meeting`).
5. **Business-Rule Accuracy:** Preserve domain-specific status rules (e.g., past-due meetings are `Past`, not `Overdue`; `All` retains `Past` and `Cancelled` items; `Late Submitted` and `Turned In` map to `Completed`).
6. **Cursor Pagination:** Support deterministic ordering and duplicate-free cursor pagination (`limit` 1–50, opaque Base64URL `nextCursor`, `hasMore`).
7. **Valid Navigation:** Link cards strictly to existing application routes (`/assessments/:id`, `/submissions`, `/meetings`).

### Non-Functional Requirements
- Reuse existing `protect` and `authorize('Student')` middleware.
- Reuse existing Mongoose models with zero new collections or migrations.
- Enforce strict field whitelisting and student-scoping.
- Handle loading, empty, error, and pagination states cleanly on the frontend.

---

## 3. Architecture & Implementation Overview

### Backend Layers
- **Routing (`server/routes/studentRoutes.js`):** Mounted at `/api/student` in `server/server.js`. Applies `router.use(protect, authorize('Student'))` before `GET /timeline`.
- **Controller (`server/controllers/studentController.js`):**
  1. Validates `status`, `type`, `limit` (integer `1..50`), and `cursor` (string `<= 2048` chars).
  2. Queries enrolled `Classroom` IDs and member `Group` IDs in parallel for `req.user._id`.
  3. Fetches scoped `Assessment` + `AssessmentSubmission`, `Submission` (+ `Task` and `Group` name), and `Meeting` (`meetingType: 'STAFF_STUDENT'`, `'attendees.user': studentId`).
  4. Computes status via `timelineService` and normalizes each item.
  5. Delegates filtering, sorting, and cursor slicing to `buildTimeline()`.
- **Domain Service (`server/services/timelineService.js`):** Pure, framework-free functions (`getAssessmentTimelineStatus`, `getSubmissionTimelineStatus`, `getMeetingTimelineStatus`, `normalizeTimelineItem`, `buildTimeline`). This separation enables fast deterministic unit testing without MongoDB or HTTP mocks.

### Frontend Layers
- **Routing (`client/src/App.jsx`):** Registers `/my-activity` inside `<ProtectedRoute roles={['Student']}>`.
- **Navigation (`client/src/components/layout/AppShell.jsx`):** Adds `My Activity` immediately after `To-Do` in `NAV_ITEMS` with `roles: ['Student']`, plus matching `PAGE_META['/my-activity']`.
- **Page (`client/src/pages/MyActivityPage.jsx`):** Manages status tabs, type `<select>`, date grouping via `getDateGroup(item.activityAt)`, skeleton loading, retryable error state, empty state, and `Load more activities` cursor pagination using existing CSS primitives (`card`, `toolbar`, `tabs`, `StatusPill`, `EmptyState`).

---

## 4. Key Implementation Decisions

| Decision | Choice Made | Rationale |
|---|---|---|
| **Pure Service Layer** | Extracted status/normalization/sorting/pagination into `server/services/timelineService.js` | Keeps business rules testable via `node --test` and decoupled from Mongoose/Express. |
| **Zero New Models** | Reused existing `Classroom`, `Assessment`, `AssessmentSubmission`, `Submission`, `Task`, `Group`, and `Meeting` models | Avoids schema drift, data-sync bugs, and unnecessary migrations for an MVP. |
| **Deterministic Multi-Bucket Sort** | `Overdue` (bucket 0, oldest deadline first) → `Upcoming` (bucket 1, nearest deadline first) → `Completed` (2), `Past` (3), `Cancelled` (4) newest `activityAt` first, tie-broken by `${type}:${id}` | Surfaces urgent work first while ensuring stable cursor comparisons across equal timestamps. |
| **Opaque Base64URL Cursor** | Encodes `{ bucket, sortValue, uniqueKey }` | Prevents duplicate/skipped items across pages without exposing internal DB state. |
| **Meetings Past vs. Overdue** | Past scheduled meetings without `Completed`/locked MOM map to `Past` (visible in `All`, not `Overdue`) | Attendance is host-controlled; a past meeting without locked MOM does not automatically imply student delinquency. |
| **Safe Destination Mapping** | Assessments → `/assessments/:id`; Submissions → `/submissions`; Meetings → `/meetings` | Matches existing routes in `client/src/App.jsx` without inventing unsupported detail pages. |

---

## 5. API Design (`GET /api/student/timeline`)

**Authentication:** `Authorization: Bearer <JWT>` (`401` if missing/invalid, `403` for `Admin` or `Staff`).

**Query Parameters:**
- `status`: `All` (default) | `Upcoming` | `Overdue` | `Completed` (`400` otherwise)
- `type`: `All` (default) | `Assessment` | `Submission` | `Meeting` (`400` otherwise)
- `limit`: integer `1`–`50`, default `20` (`400` otherwise)
- `cursor`: opaque Base64URL string returned by `nextCursor` (`400` if malformed)

**Response Shape (`200 OK`):**
```json
{
  "items": [
    {
      "id": "submission:...",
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

---

## 6. Data Privacy & Security Considerations

- **Server-Derived Identity:** `studentId` comes strictly from `req.user._id` after JWT verification, `isActive` check, and inactivity enforcement (`protect` middleware). Request query parameters cannot override the target student.
- **Scoped Queries:**
  - Assessments require `Classroom.enrolledStudents` membership; `AssessmentSubmission` is queried with `student: studentId`.
  - Project submissions require `student: studentId` or `group` in `Group.find({ members: studentId })`.
  - Meetings require `meetingType: 'STAFF_STUDENT'` and `'attendees.user': studentId`, excluding `ADMIN_STAFF` governance meetings.
- **Field Whitelisting via `.select()` & Normalization:**
  - Excludes assessment `instructions`, `attachments`, `classComments`, and `AssessmentSubmission` `files`, `marks`, `feedback`, `privateComments`.
  - Excludes submission `versions.files`, `versions.notes`, `marks`, `feedback`, `nonSubmissionReason`, `nonSubmissionRemarks`, and `evaluatedBy`.
  - Excludes meeting `attendees`, `rescheduleRequests`, `venueOrLink`, `agenda`, and unlocked/locked MOM `discussionPoints`, `actionItems`, `summary`.

---

## 7. Testing Strategy & Summary of Results

1. **Unit Tests (`server/tests/timelineService.test.js`):** 27/27 tests passed via `npm test` (`node --test`), validating all Assessment, Submission, and Meeting status rules, normalization errors, filtering, bucket ordering, cursor pagination without duplicates, and invalid parameter rejection.
2. **Static & Route Consistency Checks:** `node --check` passed on all server `.js` files; all 10 route modules loaded and verified handler functions.
3. **Production Build:** `npm --prefix client run build` succeeded (`vite build` transformed 2006 modules in 8.47s).
4. **Live API & Browser Verification:** Verified `/api/health` (`200`), unauthenticated `401`, Admin/Staff `403`, Student `200` filter/validation/cursor pagination against live MongoDB, Student/Admin/Staff sidebar isolation and route redirects, and zero browser console/network errors.

Full details and exact command outputs are recorded in [TESTING_REPORT.md](TESTING_REPORT.md).

---

## 8. Known Limitations

1. **In-Memory Pagination Scalability Limitation:** `getStudentTimeline` fetches all privacy-scoped assessments, submissions, and meetings for the student, normalizes and sorts them in memory inside `timelineService.buildTimeline`, and slices the requested page afterward rather than performing database-level pagination. For students with very large historical datasets, latency and memory usage grow linearly with total records.
2. **Coarse Deep Links for Submissions & Meetings:** Clicking `Open` on Submission or Meeting cards navigates to `/submissions` or `/meetings` rather than scrolling to or highlighting a specific item.
3. **StatusPill Tone Mapping:** `client/src/components/common/StatusPill.jsx` does not define explicit color entries for `Upcoming` or `Past`, so those pills render with the default `slate` style (while displaying clear text labels).
4. **Date Grouping vs. Card Timestamp:** `MyActivityPage.jsx` groups cards by `item.activityAt` while cards display `item.deadline || item.activityAt`.
5. **Mobile Topbar Height:** At `390px` viewport width, long page subtitles in `AppShell` wrap inside the fixed `64px` `.topbar`, causing minor vertical overlap with the page heading (no horizontal overflow occurs).

---

## 9. Future Improvements

- Move cross-collection filtering/pagination closer to MongoDB (e.g., indexed projections or bounded time-window queries) if per-student activity counts scale substantially.
- Add query-parameter selection support on `/submissions` and `/meetings` for direct card highlighting.
- Add `Upcoming: 'indigo'` to `StatusPill.jsx` and change `.topbar` height on mobile to `min-height` in `layout.css`.
- Add automated Supertest + MongoDB integration tests for `/api/student/timeline` and React Testing Library / Playwright E2E coverage.
