# Technical Interview Preparation — Student Portal & My Activity

Concise architectural notes and realistic Q&A grounded in the actual codebase.

---

## 1. Core System Walkthrough

### MERN Architecture
- **MongoDB + Mongoose (`server/models/`):** 11 schemas (`User`, `Classroom`, `Assessment`, `AssessmentSubmission`, `Group`, `Task`, `Submission`, `Meeting`, `MessageThread`, `Message`, `Notification`) connected via `server/config/db.js`.
- **Express.js + Socket.IO (`server/server.js`, `server/socket.js`):** REST APIs under `/api/*`, static uploads under `/uploads`, global `notFound` + `errorHandler`, and real-time events (`notification:new`, `meeting:updated`, chat presence).
- **React 18 + Vite (`client/src/`):** SPA with `AuthContext`, `SocketContext`, `ToastContext`, `AppShell` role-filtered sidebar, and `ProtectedRoute` RBAC wrappers.

### Frontend-to-Backend Request Flow
1. User signs in at `/login` (`LoginPage.jsx` → `AuthContext.login()` → `POST /api/auth/login`).
2. `api.js` stores the returned JWT in `localStorage` (`spd_token`) and injects `Authorization: Bearer <token>` on every request.
3. During local dev, Vite (`client/vite.config.js`) proxies `/api`, `/uploads`, and `/socket.io` to the Express backend (`http://localhost:5001` locally, `5000` default).
4. Express runs `protect` → `authorize(...roles)` → controller → Mongoose query → JSON response (or `errorHandler` on error). If `401` occurs on non-login routes, `api.js` clears the token and dispatches `spd:unauthorized`.

### Authentication & Authorization (`server/middleware/auth.js`)
- **Authentication (`protect`):** Verifies JWT (`jsonwebtoken`), fetches `User` without `password`, checks `isActive`, enforces inactivity limits (`>5` days Student, `>10` days Staff, automatically setting `isActive = false` when breached), throttles `lastActiveAt` updates (every 60s), and attaches `req.user`.
- **Authorization (`authorize(...roles)`):** Returns `403` if `req.user.role` is not permitted.
- **Record-Level Scoping:** Controllers further verify ownership/membership (e.g., `Classroom.enrolledStudents`, `Group.members`, `Meeting.attendees.user`).

### My Activity Implementation & API Design
- **Endpoint:** `GET /api/student/timeline?status=All&type=All&limit=20&cursor=...` (`Student`-only).
- **Zero New Models:** Aggregates from `Assessment` + `AssessmentSubmission`, `Submission` + `Task` + `Group`, and `Meeting` (`STAFF_STUDENT`) in `studentController.js`.
- **Pure Service Layer (`server/services/timelineService.js`):** Separates status computation, item normalization, multi-bucket sorting, and Base64URL cursor pagination from Express/Mongoose so business rules are unit-tested deterministically.
- **Multi-Bucket Sort & Cursor Pagination:**
  - Buckets: `Overdue (0)` oldest deadline first → `Upcoming (1)` nearest deadline first → `Completed (2)`, `Past (3)`, `Cancelled (4)` newest `activityAt` first.
  - Tie-breaker: `${item.type}:${item.id}` (`uniqueKey`) ensures strict total ordering.
  - Cursor encodes `{ bucket, sortValue, uniqueKey }` in `base64url`; next-page filtering returns strictly items ordered after the cursor, preventing duplicates.

### Testing, Code0 Usage & Trade-Offs
- **Testing:** 27 unit tests in `server/tests/timelineService.test.js` using Node's built-in `node --test` (plus `node --check`, `vite build`, live API RBAC checks, and browser verification).
- **Code0 Usage:** Used read-only during discovery, PRD/UX scoping, schema/privacy review, and technical specification (`docs/CODE0_DEVELOPMENT_LOG.md`). Implementation, tests, and verification were authored and validated independently.
- **Primary Trade-Off (Scalability):** Fetching privacy-scoped records and sorting/paginating in memory avoids complex cross-collection MongoDB `$unionWith` pipelines and keeps MVP code simple, at the cost of linear `O(N)` memory/CPU growth as a student's multi-year activity history grows.

---

## 2. Likely Technical Interview Questions & Answers

**Q1. Why didn't you create a separate `TimelineActivity` MongoDB collection?**  
*Answer:* Creating a separate collection would duplicate state from `AssessmentSubmission`, `Submission`, and `Meeting` and require keeping it synchronized across every create/grade/submit/MOM-lock mutation. Aggregating read-only from existing models guarantees a single source of truth with zero schema migrations for the MVP.

**Q2. How do you prevent a student from viewing another student's data on `/api/student/timeline`?**  
*Answer:* First, `protect` + `authorize('Student')` ensure only authenticated students can call the endpoint, and `studentId` is taken strictly from `req.user._id` (never from query params). Second, every Mongoose query filters by enrollment (`enrolledStudents: studentId`), membership (`student: studentId` or `members: studentId`), or `attendees.user: studentId`. Third, `.select()` whitelists only summary fields—excluding comments, file URLs, grades, feedback, and MOM content.

**Q3. Why are past scheduled meetings marked `Past` instead of `Overdue`?**  
*Answer:* In `Meeting.js`, `status` is host-controlled (`Scheduled`, `Completed`, `Cancelled`). A meeting whose `scheduledAt` passed without the host locking MOM or marking it `Completed` doesn't mean the student missed a deadline. Marking it `Past` keeps it visible under `All` without polluting the student's `Overdue` action list.

**Q4. How does your cursor pagination avoid duplicate or skipped items when items share the same timestamp?**  
*Answer:* `getSortKey()` computes `{ bucket, sortValue, uniqueKey }` where `uniqueKey` is `${item.type}:${item.id}`. Both `compareItems()` and the cursor filter compare all three fields lexicographically, so equal timestamps always have a deterministic order.

**Q5. What is the biggest scalability bottleneck in your implementation, and how would you fix it?**  
*Answer:* Currently, `getStudentTimeline` fetches all matching assessments, submissions, and meetings for the student before sorting and slicing in memory. If record volume per student became large, I would push filtering and date bounds to MongoDB (or use indexed materialized projections / `$unionWith` with compound `(sortKey, _id)` cursors) and add compound indexes tailored to those queries.

**Q6. Why did you keep `timelineService.js` free of Mongoose and Express imports?**  
*Answer:* Separating pure domain rules (status transitions, normalization, sorting, cursor encoding) from I/O lets us run 27 deterministic tests in ~165ms using Node's built-in `node --test` without needing a database connection or HTTP server.

**Q7. What happens if a `Project Submission` is submitted after the deadline (`Late Submitted`) or a `Turned In` assessment is past due?**  
*Answer:* Both map to `Completed` on the timeline—`Late Submitted` / `Evaluated` / `Submitted` submissions and `Turned In` / `Graded` assessments represent finished student actions, whereas only unsubmitted items past deadline with no versions (`Pending` / `Non-Submitted` with `versions.length === 0`, or `Assigned` assessments past `dueDate`) map to `Overdue`.

**Q8. How did you use Code0 responsibly without blindly trusting AI output?**  
*Answer:* Code0 was used in read-only mode to map existing routes/models and draft the technical feasibility spec (identifying existing deep links and privacy exclusions). I independently checked the actual files—for instance catching that `server/config/db.js` uses external `MONGO_URI` rather than `mongodb-memory-server`—and verified all behavior with unit tests, `vite build`, live API calls, and browser inspection.
