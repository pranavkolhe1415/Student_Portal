# AI Development Experience — Code0

This log documents **4 genuine Code0-assisted activities** during discovery, prioritization, requirements definition, and technical specification for **Student Portal**, clearly separating AI assistance from independent engineering inspection, implementation, testing, and defect resolution.

> **Verification Note:** Evidence is drawn from the published hub artifacts ([`01-Product-Discovery/Student-Portal-Product-Discovery.md`](https://github.com/pranavkolhe1415/frigga-software-developer-intern-challenge/blob/main/01-Product-Discovery/Student-Portal-Product-Discovery.md) and [`02-Product-Prioritization/Product-Improvement-Backlog.md`](https://github.com/pranavkolhe1415/frigga-software-developer-intern-challenge/blob/main/02-Product-Prioritization/Product-Improvement-Backlog.md)) as well as retrospective engineering planning notes preserved locally outside Git. Because exact verbatim prompt transcripts were not archived, task descriptions below are labeled as `[Retrospective summary — exact prompt transcript not archived]`. Any earlier Code0 exploration of external repositories (such as Excalidraw) has no artifact in this repository and is marked `[Pending confirmation — external to this repository]`.

---

## Activity 1: Repository Discovery & Architecture Mapping

- **Development Problem:** Needed an accurate map of the existing `Student_Portal` MERN codebase—roles, routes, auth middleware, and Mongoose models—before designing a new student feature.
- **How Code0 Was Used:** `[Retrospective summary — exact prompt transcript not archived]` Used Code0 in read-only analysis mode across `Student_Portal` to catalog frontend pages, Express routers, middleware, schemas, and potential gaps.
- **Useful Output or Suggestion:** Generated `01-Product-Discovery/Student-Portal-Product-Discovery.md` identifying 10 backend route modules, `server/middleware/auth.js` JWT/inactivity logic, 11 Mongoose models, and 10 improvement areas (including missing automated tests and fragmented student activity views).
- **What I Independently Inspected, Tested, or Corrected:** Directly read `server/server.js`, `server/middleware/auth.js`, `server/config/db.js`, `server/routes/*.js`, and `client/src/App.jsx`. Caught and corrected a documentation mismatch where the prior README claimed `mongodb-memory-server` / `USE_MEMORY_DB=true` support even though `server/config/db.js` actually connects directly via `MONGO_URI`.
- **Final Outcome:** Established a verified, file-and-line-referenced baseline without altering existing functionality.

---

## Activity 2: Product Prioritization & MVP Scoping (PRD)

- **Development Problem:** Needed to select one high-value student improvement from the 10 discovered opportunities and define strict MVP boundaries.
- **How Code0 Was Used:** `[Retrospective summary — exact prompt transcript not archived]` Used Code0 to structure an Impact vs. Effort prioritization backlog (`02-Product-Prioritization/Product-Improvement-Backlog.md`) and draft the initial Product Requirements Document.
- **Useful Output or Suggestion:** Prioritized the **Unified Student Activity Timeline** (`F01`), framed functional/non-functional requirements (`FR-01`–`FR-08`), and surfaced edge cases (duplicate entries, late submissions, missing deadlines, and broken links).
- **What I Independently Inspected, Tested, or Corrected:** Narrowed the initial PRD scope (which originally included tasks, notifications, and announcements) to an implementable, verifiable MVP covering **Assessments**, **Project Submissions**, and **Meetings (`STAFF_STUDENT`)** with zero new database models.
- **Final Outcome:** Locked a clean, realistic MVP scope before engineering began.

---

## Activity 3: Schema, Privacy & Access-Control Feasibility Review

- **Development Problem:** Aggregating multiple Mongoose collections onto one student endpoint risked leaking instructor-only comments, other students' grades/submissions, or unlocked/private meeting minutes.
- **How Code0 Was Used:** `[Retrospective summary — exact prompt transcript not archived]` Used Code0 to inspect the Assessment, AssessmentSubmission, Submission, Task, Group, Classroom, and Meeting schemas and existing controllers (`classroomController.js`, `submissionController.js`, `meetingController.js`).
- **Useful Output or Suggestion:** Documented student-scoping predicates (`Classroom.enrolledStudents`, `Group.members`, `Meeting.attendees.user` + `meetingType: 'STAFF_STUDENT'`), a field-exclusion checklist, and valid existing frontend destinations (`/assessments/:assessmentId`, `/submissions`, `/meetings`) summarized in `docs/TECHNICAL_ASSESSMENT.md`.
- **What I Independently Inspected, Tested, or Corrected:** Verified `.select()` projections in `server/controllers/studentController.js`, tested `401` (unauthenticated) and `403` (Admin/Staff) responses against the live API, and inspected returned JSON payloads to confirm no comments, files, marks, feedback, or attendee lists are exposed.
- **Final Outcome:** Verified strict student isolation and zero broken navigation links.

---

## Activity 4: Status Rules, Cursor Design & Implementation Blueprint

- **Development Problem:** Assessments, project submissions, and meetings follow different domain lifecycles and needed consistent normalization, sorting, and duplicate-free pagination.
- **How Code0 Was Used:** `[Retrospective summary — exact prompt transcript not archived]` Used Code0 to synthesize the status-mapping rules (such as keeping `Turned In`/`Graded` assessments and `Late Submitted` submissions as `Completed`, and mapping past scheduled meetings to `Past` rather than `Overdue`) and propose the implementation file list.
- **Useful Output or Suggestion:** Provided the normalized item schema, status-transition matrix, UI state expectations, and target file breakdown (`studentRoutes.js`, `studentController.js`, `App.jsx`, `AppShell.jsx`, `MyActivityPage.jsx`).
- **What I Independently Inspected, Tested, or Corrected:** Refined the implementation in `timelineService.js` (bucketed `{ bucket, sortValue, uniqueKey }` Base64URL cursor) and `tests/timelineService.test.js` (27 `node --test` unit tests). During final QA, I also identified and fixed three real UI defects: adding `Upcoming`/`Past` styling to `StatusPill.jsx`, aligning date group headers and card dates in `MyActivityPage.jsx` via `getDisplayDate(item)`, and fixing mobile `.topbar` subtitle wrapping in `layout.css`.
- **Final Outcome:** Delivered a tested, verified feature with honest separation between Code0-assisted planning and developer-executed engineering and QA.

---

## External / Unverified Reference

- **Excalidraw Repository Exploration:** `[Pending confirmation — external to this repository]` No Excalidraw files or logs exist in this repository, so details from that earlier external exercise are not claimed here.
