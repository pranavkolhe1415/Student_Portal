# AI Development Experience — Code0

This log documents how **Code0** was used during discovery, prioritization, requirements definition, and technical specification for the **Student Portal** assessment, clearly distinguishing AI-assisted analysis from independent engineering verification, implementation, and testing.

> **Verification Note:** Evidence below is drawn directly from repository and workspace artifacts (`01-Product-Discovery/`, `02-Product-Prioritization/`, `03-Product-Requirements/`, `04-UX-Design/`, `05-Technical-Feasibility/`). Where exact original verbatim prompt transcripts were not archived, the documented task objective is summarized and marked `[Prompt wording reconstructed from artifact — pending confirmation]`. Any earlier Code0 exploration of external repositories (such as Excalidraw) has no artifact in this workspace and is therefore marked `[Pending confirmation — external to this repository]`.

---

## Activity 1: Repository Discovery & Architecture Mapping

- **Objective:** Understand the existing `pranavkolhe1415/Student_Portal` MERN codebase, user roles, routes, middleware, and Mongoose data relationships before proposing changes.
- **Prompt / Task Given to Code0:** Perform a read-only repository analysis of `Student_Portal` to document product purpose, Admin/Staff/Student workflows, frontend routes, Express API modules, Mongoose schemas, and improvement opportunities. `[Prompt wording reconstructed from 01-Product-Discovery/Student-Portal-Product-Discovery.md]`
- **What Code0 Helped Identify or Produce:**
  - Produced the initial architecture map in `01-Product-Discovery/Student-Portal-Product-Discovery.md`, identifying 10 backend route modules, `server/middleware/auth.js` JWT/RBAC and inactivity rules, 11 Mongoose models, and 10 product improvement opportunities (including the absence of automated tests in `package.json`, fragmented student activity tracking, and security/seed configuration risks).
- **What I Independently Inspected or Verified:**
  - Directly inspected `server/server.js`, `server/middleware/auth.js`, `server/config/db.js`, `server/routes/*.js`, and `client/src/App.jsx`.
  - Confirmed an important discrepancy during documentation review: while `.env.example` and the older `README.md` referenced `USE_MEMORY_DB` / `mongodb-memory-server`, `server/config/db.js` actually connects directly to an external MongoDB URI (`MONGO_URI`).
- **Final Outcome:** Established an accurate, file-and-line-referenced baseline of the existing application without modifying any source files during discovery.

---

## Activity 2: Product Prioritization & Feature Specification (PRD)

- **Objective:** Prioritize discovered opportunities and define clear MVP boundaries for a Student-only unified activity feature.
- **Prompt / Task Given to Code0:** Evaluate the 10 improvement opportunities using an Impact vs. Effort lens and draft a Product Requirements Document (PRD) and UX flow for the **Unified Student Activity Timeline**. `[Prompt wording reconstructed from 02-Product-Prioritization/Product-Improvement-Backlog.md and 03-Product-Requirements/Unified-Student-Activity-Timeline-PRD.md]`
- **What Code0 Helped Identify or Produce:**
  - Structured the 10-item backlog (`F01`–`F10`) in `02-Product-Prioritization/Product-Improvement-Backlog.md`, selecting **Unified Student Activity Timeline** as Proposal 1.
  - Drafted `03-Product-Requirements/Unified-Student-Activity-Timeline-PRD.md` covering FR-01 through FR-08 (auth, aggregation, normalized schema, sorting, filtering, navigation, loading/error states, pagination), explicit non-goals, and risk mitigations.
- **What I Independently Inspected or Verified:**
  - Scoped down the broader PRD wishlist (which initially mentioned tasks, notifications, and announcements) into a verifiable, tight MVP focused strictly on **Assessments**, **Project Submissions**, and **Meetings** with zero new database models.
- **Final Outcome:** Produced a focused MVP specification aligned with existing portal constraints and assessment scope.

---

## Activity 3: Schema, Privacy & Access-Control Feasibility Review

- **Objective:** Ensure the proposed `GET /api/student/timeline` aggregation endpoint could not leak private student data, instructor comments, or restricted meeting minutes.
- **Prompt / Task Given to Code0:** Inspect the Assessment, AssessmentSubmission, Submission, Task, Group, Classroom, and Meeting schemas and existing controllers to define student-scoping queries, field exclusions, and valid frontend deep links. `[Prompt wording reconstructed from 05-Technical-Feasibility/Final-Technical-Specification.md]`
- **What Code0 Helped Identify or Produce:**
  - Documented exact scoping predicates (`Classroom.enrolledStudents`, `Group.members`, `Meeting.meetingType === 'STAFF_STUDENT'` + `attendees.user`) and a whitelist/exclusion list in `05-Technical-Feasibility/Final-Technical-Specification.md` (Sections F & G).
  - Flagged that `/submissions/:id` and `/meetings/:id` routes do not exist in `client/src/App.jsx`, whereas `/assessments/:assessmentId` does exist and checks enrollment.
- **What I Independently Inspected or Verified:**
  - Verified `server/controllers/studentController.js` `.select()` projections and `.populate()` clauses against `Assessment.js`, `AssessmentSubmission.js`, `Submission.js`, `Meeting.js`, and `client/src/App.jsx` routes.
  - Confirmed that `privateComments`, `classComments`, `files`, `marks`, `feedback`, `attendees`, `rescheduleRequests`, and `mom.summary` are excluded from the timeline response.
- **Final Outcome:** Prevented cross-student data exposure and broken deep links before code integration.

---

## Activity 4: Implementation Blueprint & Status-Rule Specification for My Activity

- **Objective:** Finalize deterministic status rules, cursor format, and exact backend/frontend file targets prior to implementation.
- **Prompt / Task Given to Code0:** Prepare a technical specification for **My Activity** covering status calculation rules for Assessments, Submissions, and Meetings, API contract, pagination cursor structure, and proposed file changes. `[Prompt wording reconstructed from 05-Technical-Feasibility/Final-Technical-Specification.md]`
- **What Code0 Helped Identify or Produce:**
  - Specified the core status mapping rules (including keeping `Turned In`/`Graded` assessments and `Late Submitted`/`Evaluated` submissions as `Completed`, and mapping past non-completed meetings to `Past` rather than `Overdue`), UI state requirements, and target files (`studentRoutes.js`, `studentController.js`, `App.jsx`, `AppShell.jsx`, `MyActivityPage.jsx`).
- **What I Independently Implemented, Tested & Verified:**
  - The actual implementation in commit `2a5fda2` (`timelineService.js`, `studentController.js`, `studentRoutes.js`, `MyActivityPage.jsx`, `AppShell.jsx`, `App.jsx`, and `tests/timelineService.test.js`) refined the design—for example, using a bucketed `{ bucket, sortValue, uniqueKey }` cursor in `timelineService.js` and adding 27 automated unit tests under `node --test`.
  - Independently executed `npm test` (27/27 pass), `node --check` syntax validation, `vite build`, live API RBAC/filter/pagination checks against MongoDB, and live browser UI/console verification.
- **Final Outcome:** Clear separation between AI-assisted technical specification and developer-owned implementation, testing, and verification.

---

## External / Unverified Activity Record

- **Excalidraw Repository Exploration:** `[Pending confirmation — external to this repository]` No Excalidraw files, notes, or analysis logs are stored inside this repository, so details of that earlier exploratory session are intentionally not fabricated here.
