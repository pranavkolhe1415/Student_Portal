# Testing & Verification Report

**Project:** Student Portal  
**Branch:** `feature/student-portal-improvements`  
**Verification Date:** December 20, 2026  

---

## 1. Automated Backend Unit Tests

**Command:**
```bash
cd server
npm test
# Runs: node --test
```

**Scope:** `server/tests/timelineService.test.js` (pure business logic in `server/services/timelineService.js`; does not hit MongoDB or Express).

**Result:** **27 / 27 passed, 0 failed, 0 skipped** (`duration_ms: 183.7601`).

Breakdown of verified test groups:
- Assessment status rules (`Turned In` / `Graded` → `Completed`; `Assigned` past deadline → `Overdue`; future → `Upcoming`): **4/4 passed**
- Project submission status rules (`Late Submitted` / `Evaluated` → `Completed`; `Pending` with no versions past deadline → `Overdue`; before deadline → `Upcoming`): **4/4 passed**
- Meeting status rules (`Completed` / locked MOM → `Completed`; future scheduled → `Upcoming`; past scheduled → `Past`, not `Overdue`; `Cancelled` → `Cancelled`): **5/5 passed**
- Normalization validation (consistent shape, missing required fields error, invalid `activityAt` error): **3/3 passed**
- Filtering & ordering (`status` filter, `type` filter, `All` includes every status, `Overdue` ordered before `Upcoming`): **4/4 passed**
- Cursor pagination (`limit` sizing, `nextCursor` page 2 with zero duplicates, final page `hasMore: false` / `nextCursor: null`): **3/3 passed**
- Invalid input rejection (invalid `status`, invalid `type`, `limit > 50`, invalid `cursor`): **4/4 passed**

---

## 2. Backend Syntax & Route Consistency Checks

| Check | Command / Method | Result |
|---|---|---|
| JavaScript syntax check (`server/**/*.js`) | `node --check` on every `.js` file under `server/` (excluding `node_modules`) | **Passed** — 0 syntax errors |
| Route & controller module loading | Node script requiring all 10 files in `server/routes/` and verifying every route layer handler is `typeof === 'function'` | **Passed** — all 10 routers (`adminRoutes`, `authRoutes`, `classroomRoutes`, `groupRoutes`, `meetingRoutes`, `messageRoutes`, `notificationRoutes`, `studentRoutes`, `submissionRoutes`, `taskRoutes`) verified |

---

## 3. Frontend Production Build

**Command:**
```bash
npm --prefix client run build
# Runs: vite build
```

**Result:** **Passed** (`built in 8.84s`).
- Modules transformed: `2006`
- Output artifacts generated:
  - `dist/index.html` (`0.80 kB`)
  - `dist/assets/index-Ca9yYgSc.css` (`21.69 kB`)
  - `dist/assets/index-BVC20Ei2.js` (`627.78 kB`)
- Note: Vite emitted its standard chunk-size informational notice (`> 500 kB` minified bundle).

---

## 4. Live API & Authorization Verification

Executed against the running Express server (`http://localhost:5001`) connected to the configured external MongoDB database (read-only checks + demo login; no database records created, seeded, or dropped):

| Check | Request | Observed Response |
|---|---|---|
| Health check | `GET /api/health` | `200 OK` — `{ status: "ok", service: "Student Portal Development API" }` |
| Unauthenticated request | `GET /api/student/timeline` (no token) | `401 Unauthorized` — `Authentication required. Please sign in.` |
| Admin authorization | `GET /api/student/timeline` (Admin JWT) | `403 Forbidden` — `Access denied. Required role: Student.` |
| Staff authorization | `GET /api/student/timeline` (Staff JWT) | `403 Forbidden` — `Access denied. Required role: Student.` |
| Student full timeline | `GET /api/student/timeline?status=All&type=All&limit=20` | `200 OK` — `4` items (`Submission`, `Meeting`; statuses `Upcoming`, `Completed`), `hasMore: false` |
| Student status filters | `status=Upcoming`, `status=Overdue`, `status=Completed` | `200 OK` — `1`, `0`, and `3` items respectively |
| Student type filters | `type=Assessment`, `type=Submission`, `type=Meeting` | `200 OK` — `0`, `3`, and `1` items respectively |
| Invalid query validation | `status=Invalid`, `type=Invalid`, `limit=99`, `cursor=badcursor` | `400 Bad Request` for all 4 cases |
| Cursor pagination | `limit=2` followed by `cursor=<nextCursor>` | Page 1: `2` items (`hasMore: true`); Page 2: `2` items (`0` overlapping IDs) |
| Field privacy inspection | Inspected returned item keys & `metadata` keys | Only `id`, `type`, `title`, `description`, `status`, `deadline`, `activityAt`, `link`, `metadata` (`mode`/`groupName` or `subject`/`durationMinutes`); no comments, files, marks, feedback, or attendee lists |
| Existing student APIs | `GET /api/classrooms/todo/list`, `/submissions`, `/meetings`, `/classrooms`, `/groups`, `/tasks` | All returned `200 OK` |

---

## 5. Browser UI & Console Verification

Verified via automated browser inspection against `http://localhost:5174/`:

- **Console & Network Errors:** `0` console errors and `0` failed network requests (`>= 400`) during login, Student Dashboard, My Activity filtering, navigation, Admin session, and Staff session.
- **Student Sidebar Order:** Verified `My Activity` renders immediately after `To-Do` (`Overview`, `Enrolled Classrooms`, `To-Do`, `My Activity`, `Project Groups`, `Problem Statements`, `Submissions & Grades`, `Meetings & MOM`).
- **Admin & Staff Isolation:** Verified `My Activity` does **not** appear in Admin or Staff sidebars, and navigating directly to `/my-activity` as Admin or Staff redirects to `/`.
- **My Activity Filters & Cards:** Verified `All` (4), `Upcoming` (1), `Overdue` (0 — empty state `"No activities found"`), `Completed` (3), and type selector (`Submission` 3, `Meeting` 1, `Assessment` 0), date headings, status pills, and `Open` link navigation (`/submissions` and back).
- **Responsive Check (`390x844`):** Verified `0` horizontal overflow (`html`/`body`/`main` widths `<= 390px`, cards `~351.3px`) and `18px` vertical clearance between `.topbar` (`y=181.81px`) and the `My Activity` heading (`y=199.81px`) after updating mobile `.topbar` height to `auto`.
- **UI Defect Fixes Re-Verified:** Confirmed `Upcoming` `StatusPill` renders with `status-pill--indigo`, and date group headers match each card's displayed date (`Saturday, January 2, 2027` → `Due date: Jan 2, 2027, 7:52 PM`; `Friday, December 18, 2026` → `Activity date: Dec 18, 2026, 7:52 PM`).

---

## 6. Manual Test Checklist

- [x] `npm test` passes all 27 unit tests in `server/tests/timelineService.test.js`
- [x] Frontend production build (`npm --prefix client run build`) completes with exit code 0
- [x] `/api/health` returns `200 OK`
- [x] Unauthenticated `/api/student/timeline` returns `401`; Admin & Staff receive `403`
- [x] Student sidebar places `My Activity` directly after `To-Do`; Admin/Staff sidebars unchanged
- [x] Status and type filters return expected subsets and clear empty states
- [x] Cursor pagination returns non-overlapping pages
- [ ] Live assessment card rendering in My Activity with an enrolled classroom + assessment record (demo student `student@portal.edu` had `0` enrolled classrooms in the current database)

---

## 7. Known Untested Areas

1. **Automated Controller & MongoDB Integration Tests:** No automated test runner currently executes `getStudentTimeline` against `mongodb-memory-server` or a dedicated test database (behavior was verified manually via live API calls instead).
2. **Assessment & Overdue Cards in Live DB UI:** Because `student@portal.edu` currently has `0` enrolled classrooms and `0` overdue items in the existing database, Assessment and Overdue card rendering was verified via unit tests (`timelineService.test.js`) and empty-state UI rendering rather than live populated Assessment/Overdue records.
3. **Cross-Student Isolation Multi-Account Probe:** Tested with the primary Student, Admin, and Staff accounts; automated multi-student cross-enrollment penetration tests were not run.
4. **Frontend Component & E2E Test Suite:** No Vitest/Jest/Playwright suite exists in `client/package.json`.
