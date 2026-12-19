# Manual Test Cases — Student Portal & My Activity

Execution results below reflect checks actually run on **December 20, 2026** against the local Express API (`http://localhost:5001`), Vite frontend (`http://localhost:5174`), and configured external MongoDB database. Any scenario not directly executed is marked **Not Tested**.

---

## 1. Authentication & Authorization

| ID | Scenario | Steps / Request | Expected Result | Actual Execution Result | Status |
|---|---|---|---|---|---|
| **TC-AUTH-01** | Student login via `/login` | Sign in using the seeded Student demo account (`student@portal.edu`) | Redirect to `/`, JWT stored, Student workspace & badge shown | Logged in as Aarav Sharma (`Student • CS2601`), redirected to `/` | **Passed** |
| **TC-AUTH-02** | Admin login via `/login` | Sign in using the seeded Admin demo account (`admin@portal.edu`) | Redirect to `/`, Admin workspace & badge shown | Logged in as Dr. Eleanor Vance (`Admin • ADM-001`), redirected to `/` | **Passed** |
| **TC-AUTH-03** | Staff login via `/login` | Sign in using the seeded Staff demo account (`julian.mercer@portal.edu`) | Redirect to `/`, Staff workspace shown | Logged in as Prof. Julian Mercer (`Staff`), redirected to `/` | **Passed** |
| **TC-AUTH-04** | Invalid credentials | `POST /api/auth/login` with wrong password | `401 Unauthorized` | Not executed in this session | **Not Tested** |
| **TC-AUTH-05** | Unauthenticated `/my-activity` route | Open `/my-activity` while signed out | Redirect to `/login` | — | **Not Tested** |
| **TC-AUTH-06** | Admin accessing `/my-activity` | Sign in as Admin, navigate directly to `/my-activity` | Redirected to `/`; `My Activity` absent from sidebar | Redirected to `http://localhost:5174/`; sidebar contained only Admin items | **Passed** |
| **TC-AUTH-07** | Staff accessing `/my-activity` | Sign in as Staff, navigate directly to `/my-activity` | Redirected to `/`; `My Activity` absent from sidebar | Redirected to `http://localhost:5174/`; sidebar contained only Staff items | **Passed** |

---

## 2. Admin & Staff Role Workflows

| ID | Scenario | Steps | Expected Result | Actual Execution Result | Status |
|---|---|---|---|---|---|
| **TC-ADM-01** | Admin sidebar & overview | Sign in as Admin, view Overview and sidebar | Sidebar shows `Overview`, `Users & Mapping`, `Messages`, `Meetings & MOM` | Verified in browser; overview loaded with 0 console errors | **Passed** |
| **TC-ADM-02** | Admin user CRUD / CSV bulk upload | Create/edit user or upload CSV on `/admin/users` | User persisted and visible in directory | Not executed (no DB write/mutation checks performed) | **Not Tested** |
| **TC-STF-01** | Staff sidebar & overview | Sign in as Staff, view Overview and sidebar | Sidebar shows `Overview`, `Classroom`, `Project Groups`, `Problem Statements`, `Submissions & Grades`, `Messages`, `Meetings & MOM` | Verified in browser; overview loaded with 0 console errors | **Passed** |
| **TC-STF-02** | Staff classroom/assessment/grading flows | Create classroom, assessment, evaluate submission | Records created and graded | Not executed (no DB write/mutation checks performed) | **Not Tested** |

---

## 3. Student Workflows (Existing & My Activity)

| ID | Scenario | Steps | Expected Result | Actual Execution Result | Status |
|---|---|---|---|---|---|
| **TC-STU-01** | Student sidebar placement | Sign in as Student, inspect sidebar | `My Activity` appears immediately after `To-Do` | Verified in browser (`Overview`, `Enrolled Classrooms`, `To-Do`, `My Activity`, `Project Groups`, ...) | **Passed** |
| **TC-STU-02** | Student existing API health | Authenticated GETs to `/classrooms/todo/list`, `/submissions`, `/meetings`, `/classrooms`, `/groups`, `/tasks` | All return `200 OK` | Verified via Node HTTP script; all 6 endpoints returned `200` | **Passed** |
| **TC-ACT-01** | Load `My Activity` (`All` view) | Click `My Activity` in Student sidebar | Skeleton shown while loading, then date-grouped cards rendered | Loaded `4` activities across 2 date groups (`Submission` + `Meeting`) with 0 console errors | **Passed** |
| **TC-ACT-02** | Status filter: `Upcoming` | Click `Upcoming` tab | Only `Upcoming` items shown | Displayed `1` upcoming submission card | **Passed** |
| **TC-ACT-03** | Status filter: `Overdue` (empty state) | Click `Overdue` tab when 0 overdue items exist | Understandable empty state shown | Displayed `"No activities found"` empty state cleanly | **Passed** |
| **TC-ACT-04** | Status filter: `Completed` | Click `Completed` tab | Only `Completed` items shown (`Submission` + `Meeting`) | Displayed `3` completed cards (`1` Meeting, `2` Submissions) | **Passed** |
| **TC-ACT-05** | Activity type filter | Select `Submission`, `Meeting`, `Assessment`, `All` | List updates per selected type | `Submission` (`3`), `Meeting` (`1`), `Assessment` (`0` empty state), `All` (`4`) | **Passed** |
| **TC-ACT-06** | Open card navigation | Click `Open` on a Submission card and return | Navigates to `/submissions` cleanly; back returns to `/my-activity` | Navigated to `/submissions` (`Deliverables & Evaluation`) and back cleanly | **Passed** |
| **TC-ACT-07** | Assessment card UI rendering | View an enrolled Assessment card & open `/assessments/:id` | Assessment card shows due date & navigates to `/assessments/:id` | Live DB student had `0` enrolled classrooms; business logic verified via unit tests only | **Not Tested** |
| **TC-ACT-08** | Responsive layout (`390x844`) | Resize viewport to mobile width on `/my-activity` | No horizontal overflow (`scrollWidth <= clientWidth`) | `0` horizontal overflow (widths `<= 390px`); minor vertical subtitle wrap in fixed `64px` topbar observed | **Passed** |
| **TC-ACT-09** | Load-more UI button & error retry UI | Trigger `hasMore: true` or network error in UI | `Load more activities` appends without duplicates; error shows `Try again` | Cursor pagination verified at API level; UI error/load-more click not triggered manually | **Not Tested** |

---

## 4. API Authorization & Error Handling (`/api/student/timeline`)

| ID | Scenario | Request | Expected Result | Actual Execution Result | Status |
|---|---|---|---|---|---|
| **TC-API-01** | API health endpoint | `GET /api/health` | `200 OK` with `status: "ok"` | `200` `{ status: 'ok', service: 'Student Portal Development API' }` | **Passed** |
| **TC-API-02** | Missing auth token | `GET /api/student/timeline` without header | `401 Unauthorized` | `401` `{ message: 'Authentication required. Please sign in.' }` | **Passed** |
| **TC-API-03** | Admin role denied | `GET /api/student/timeline` with Admin JWT | `403 Forbidden` | `403` `{ message: 'Access denied. Required role: Student.' }` | **Passed** |
| **TC-API-04** | Staff role denied | `GET /api/student/timeline` with Staff JWT | `403 Forbidden` | `403` `{ message: 'Access denied. Required role: Student.' }` | **Passed** |
| **TC-API-05** | Invalid `status` param | `GET /api/student/timeline?status=Invalid` | `400 Bad Request` | `400` `{ message: 'Invalid status filter.' }` | **Passed** |
| **TC-API-06** | Invalid `type` param | `GET /api/student/timeline?type=Invalid` | `400 Bad Request` | `400` `{ message: 'Invalid activity type filter.' }` | **Passed** |
| **TC-API-07** | Out-of-range `limit` param | `GET /api/student/timeline?limit=99` | `400 Bad Request` | `400` `{ message: 'Limit must be an integer between 1 and 50.' }` | **Passed** |
| **TC-API-08** | Malformed `cursor` param | `GET /api/student/timeline?cursor=badcursor` | `400 Bad Request` | `400` `{ message: 'Invalid timeline cursor.' }` | **Passed** |
| **TC-API-09** | Cursor pagination consistency | `limit=2` then `cursor=<nextCursor>` | Non-overlapping pages (`hasMore` accurate) | Page 1: `2` items (`hasMore: true`); Page 2: `2` items (`0` overlap) | **Passed** |
| **TC-API-10** | Cross-student isolation | Student A requests timeline when Student B has records | Student A never sees Student B's items | Not executed with two separate student accounts in live DB | **Not Tested** |
