const test = require("node:test");
const assert = require("node:assert/strict");

const {
  TIMELINE_STATUS,
  getAssessmentTimelineStatus,
  getSubmissionTimelineStatus,
  getMeetingTimelineStatus,
  normalizeTimelineItem,
  buildTimeline,
} = require("../services/timelineService");


const NOW = new Date("2026-12-19T12:00:00.000Z");

test("Assessment: Turned In is Completed even after deadline", () => {
  const result = getAssessmentTimelineStatus(
    { status: "Turned In" },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Assessment: Graded is Completed", () => {
  const result = getAssessmentTimelineStatus(
    { status: "Graded" },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Assessment: Assigned past deadline is Overdue", () => {
  const result = getAssessmentTimelineStatus(
    { status: "Assigned" },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.OVERDUE);
});

test("Assessment: Assigned future deadline is Upcoming", () => {
  const result = getAssessmentTimelineStatus(
    { status: "Assigned" },
    "2026-12-20T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.UPCOMING);
});

test("Submission: Late Submitted is Completed", () => {
  const result = getSubmissionTimelineStatus(
    { status: "Late Submitted", versions: [] },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Submission: Evaluated is Completed", () => {
  const result = getSubmissionTimelineStatus(
    { status: "Evaluated", versions: [] },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Submission: Pending with no versions after deadline is Overdue", () => {
  const result = getSubmissionTimelineStatus(
    { status: "Pending", versions: [] },
    "2026-12-18T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.OVERDUE);
});

test("Submission: Pending before deadline is Upcoming", () => {
  const result = getSubmissionTimelineStatus(
    { status: "Pending", versions: [] },
    "2026-12-20T12:00:00.000Z",
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.UPCOMING);
});

test("Meeting: Completed status remains Completed", () => {
  const result = getMeetingTimelineStatus(
    { status: "Completed", scheduledAt: "2026-12-18T12:00:00.000Z" },
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Meeting: Locked MOM is Completed", () => {
  const result = getMeetingTimelineStatus(
    { status: "Scheduled", mom: { momLocked: true } },
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.COMPLETED);
});

test("Meeting: Future Scheduled meeting is Upcoming", () => {
  const result = getMeetingTimelineStatus(
    { status: "Scheduled", scheduledAt: "2026-12-20T12:00:00.000Z" },
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.UPCOMING);
});

test("Meeting: Past Scheduled meeting is Past, not Overdue", () => {
  const result = getMeetingTimelineStatus(
    { status: "Scheduled", scheduledAt: "2026-12-18T12:00:00.000Z" },
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.PAST);
});

test("Meeting: Cancelled meeting remains Cancelled", () => {
  const result = getMeetingTimelineStatus(
    { status: "Cancelled", scheduledAt: "2026-12-20T12:00:00.000Z" },
    NOW
  );

  assert.equal(result, TIMELINE_STATUS.CANCELLED);
});

test("Normalization: returns consistent timeline item", () => {
  const result = normalizeTimelineItem({
    id: "assessment:123",
    type: "Assessment",
    title: "Data Structures Quiz",
    description: "Complete the assessment.",
    status: TIMELINE_STATUS.UPCOMING,
    deadline: "2026-12-20T12:00:00.000Z",
    activityAt: "2026-12-19T10:00:00.000Z",
    link: "/assessments/123",
    metadata: { maxPoints: 100 },
  });

  assert.equal(result.id, "assessment:123");
  assert.equal(result.type, "Assessment");
  assert.equal(result.status, TIMELINE_STATUS.UPCOMING);
  assert.equal(result.deadline, "2026-12-20T12:00:00.000Z");
  assert.equal(result.metadata.maxPoints, 100);
});

test("Normalization: rejects missing required fields", () => {
  assert.throws(
    () => normalizeTimelineItem({
      id: "assessment:123",
      type: "Assessment",
    }),
    /required fields are missing/
  );
});

test("Normalization: rejects invalid activityAt", () => {
  assert.throws(
    () => normalizeTimelineItem({
      id: "assessment:123",
      type: "Assessment",
      title: "Quiz",
      status: TIMELINE_STATUS.UPCOMING,
      activityAt: "invalid-date",
      link: "/assessments/123",
    }),
    /activityAt must be a valid date/
  );
});

const timelineActivities = [
  {
    id: "assessment:1",
    type: "Assessment",
    title: "Overdue Assessment",
    status: "Overdue",
    deadline: "2026-12-17T10:00:00.000Z",
    activityAt: "2026-12-17T10:00:00.000Z",
    link: "/assessments/1",
  },
  {
    id: "assessment:2",
    type: "Assessment",
    title: "Upcoming Assessment",
    status: "Upcoming",
    deadline: "2026-12-21T10:00:00.000Z",
    activityAt: "2026-12-19T10:00:00.000Z",
    link: "/assessments/2",
  },
  {
    id: "submission:1",
    type: "Submission",
    title: "Completed Submission",
    status: "Completed",
    deadline: "2026-12-18T10:00:00.000Z",
    activityAt: "2026-12-18T11:00:00.000Z",
    link: "/submissions",
  },
  {
    id: "meeting:1",
    type: "Meeting",
    title: "Past Meeting",
    status: "Past",
    deadline: null,
    activityAt: "2026-12-18T09:00:00.000Z",
    link: "/meetings",
  },
];

test("Timeline: filters activities by status", () => {
  const result = buildTimeline({
    activities: timelineActivities,
    status: "Upcoming",
  });

  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].status, "Upcoming");
});

test("Timeline: filters activities by type", () => {
  const result = buildTimeline({
    activities: timelineActivities,
    type: "Assessment",
  });

  assert.equal(result.items.length, 2);
  assert.ok(result.items.every((item) => item.type === "Assessment"));
});

test("Timeline: All includes every activity status", () => {
  const result = buildTimeline({
    activities: timelineActivities,
    status: "All",
    type: "All",
  });

  assert.equal(result.items.length, 4);
});

test("Timeline: Overdue items are ordered before Upcoming items", () => {
  const result = buildTimeline({
    activities: timelineActivities,
  });

  assert.equal(result.items[0].status, "Overdue");
  assert.equal(result.items[1].status, "Upcoming");
});

test("Timeline: pagination returns the requested number of items", () => {
  const result = buildTimeline({
    activities: timelineActivities,
    limit: 2,
  });

  assert.equal(result.items.length, 2);
  assert.equal(result.hasMore, true);
  assert.ok(result.nextCursor);
});

test("Timeline: cursor returns the next page without duplicates", () => {
  const firstPage = buildTimeline({
    activities: timelineActivities,
    limit: 2,
  });

  const secondPage = buildTimeline({
    activities: timelineActivities,
    limit: 2,
    cursor: firstPage.nextCursor,
  });

  assert.equal(secondPage.items.length, 2);

  const firstIds = firstPage.items.map((item) => item.id);
  const secondIds = secondPage.items.map((item) => item.id);

  assert.equal(
    firstIds.some((id) => secondIds.includes(id)),
    false
  );
});

test("Timeline: final page has no next cursor", () => {
  const result = buildTimeline({
    activities: timelineActivities,
    limit: 10,
  });

  assert.equal(result.hasMore, false);
  assert.equal(result.nextCursor, null);
});

test("Timeline: rejects invalid status filter", () => {
  assert.throws(
    () => buildTimeline({
      activities: timelineActivities,
      status: "Invalid",
    }),
    /Invalid timeline status filter/
  );
});

test("Timeline: rejects invalid type filter", () => {
  assert.throws(
    () => buildTimeline({
      activities: timelineActivities,
      type: "Invalid",
    }),
    /Invalid timeline type filter/
  );
});

test("Timeline: rejects invalid page limit", () => {
  assert.throws(
    () => buildTimeline({
      activities: timelineActivities,
      limit: 100,
    }),
    /limit must be between 1 and 50/
  );
});

test("Timeline: rejects invalid cursor", () => {
  assert.throws(
    () => buildTimeline({
      activities: timelineActivities,
      cursor: "invalid-cursor",
    }),
    /Invalid timeline cursor/
  );
});
