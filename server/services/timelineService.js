
/**
 * Student Activity Timeline Service
 *
 * Pure business logic. No MongoDB or Express access.
 */

const TIMELINE_TYPES = {
  ASSESSMENT: "Assessment",
  SUBMISSION: "Submission",
  MEETING: "Meeting",
};

const TIMELINE_STATUS = {
  UPCOMING: "Upcoming",
  OVERDUE: "Overdue",
  COMPLETED: "Completed",
  PAST: "Past",
  CANCELLED: "Cancelled",
};

const ALLOWED_FILTER_STATUSES = [
  "All",
  "Upcoming",
  "Overdue",
  "Completed",
];

const ALLOWED_FILTER_TYPES = [
  "All",
  "Assessment",
  "Submission",
  "Meeting",
];

function getAssessmentTimelineStatus(submission, dueDate, now = new Date()) {
  if (submission && ["Turned In", "Graded"].includes(submission.status)) {
    return TIMELINE_STATUS.COMPLETED;
  }

  if (!dueDate) return TIMELINE_STATUS.UPCOMING;

  return new Date(dueDate) < now
    ? TIMELINE_STATUS.OVERDUE
    : TIMELINE_STATUS.UPCOMING;
}

function getSubmissionTimelineStatus(submission, deadline, now = new Date()) {
  if (!submission) {
    return deadline && new Date(deadline) < now
      ? TIMELINE_STATUS.OVERDUE
      : TIMELINE_STATUS.UPCOMING;
  }

  if (["Submitted", "Late Submitted", "Evaluated"].includes(submission.status)) {
    return TIMELINE_STATUS.COMPLETED;
  }

  const hasVersions =
    Array.isArray(submission.versions) && submission.versions.length > 0;

  if (
    ["Pending", "Non-Submitted"].includes(submission.status) &&
    deadline &&
    new Date(deadline) < now &&
    !hasVersions
  ) {
    return TIMELINE_STATUS.OVERDUE;
  }

  return TIMELINE_STATUS.UPCOMING;
}

function getMeetingTimelineStatus(meeting, now = new Date()) {
  if (meeting.status === "Cancelled") {
    return TIMELINE_STATUS.CANCELLED;
  }

  if (meeting.status === "Completed" || meeting.mom?.momLocked === true) {
    return TIMELINE_STATUS.COMPLETED;
  }

  if (!meeting.scheduledAt) return TIMELINE_STATUS.PAST;

  return new Date(meeting.scheduledAt) >= now
    ? TIMELINE_STATUS.UPCOMING
    : TIMELINE_STATUS.PAST;
}

function toISOStringOrNull(value) {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeTimelineItem({
  id,
  type,
  title,
  description = "",
  status,
  deadline = null,
  activityAt,
  link,
  metadata = {},
}) {
  if (!id || !type || !title || !status || !activityAt || !link) {
    throw new Error("Invalid timeline item: required fields are missing.");
  }

  if (!Object.values(TIMELINE_TYPES).includes(type)) {
    throw new Error("Invalid timeline item: unsupported type.");
  }

  if (!Object.values(TIMELINE_STATUS).includes(status)) {
    throw new Error("Invalid timeline item: unsupported status.");
  }

  const normalizedActivityAt = toISOStringOrNull(activityAt);

  if (!normalizedActivityAt) {
    throw new Error("Invalid timeline item: activityAt must be a valid date.");
  }

  return {
    id: String(id),
    type,
    title: String(title),
    description: String(description),
    status,
    deadline: toISOStringOrNull(deadline),
    activityAt: normalizedActivityAt,
    link,
    metadata,
  };
}

/**
 * Determines stable ordering.
 *
 * Overdue: oldest deadline first.
 * Upcoming: nearest deadline first.
 * Completed/Past/Cancelled: newest activity first.
 */
function getSortKey(item) {
  const buckets = {
    Overdue: 0,
    Upcoming: 1,
    Completed: 2,
    Past: 3,
    Cancelled: 4,
  };

  const bucket = buckets[item.status];

  if (bucket === undefined) {
    throw new Error(`Unsupported timeline status: ${item.status}`);
  }

  const dateValue = new Date(
    item.deadline || item.activityAt
  ).getTime();

  const sortValue =
    bucket <= 1 ? dateValue : -new Date(item.activityAt).getTime();

  return {
    bucket,
    sortValue,
    uniqueKey: `${item.type}:${item.id}`,
  };
}

function compareItems(a, b) {
  const first = getSortKey(a);
  const second = getSortKey(b);

  return (
    first.bucket - second.bucket ||
    first.sortValue - second.sortValue ||
    first.uniqueKey.localeCompare(second.uniqueKey)
  );
}

function encodeCursor(item) {
  const key = getSortKey(item);

  const payload = {
    bucket: key.bucket,
    sortValue: key.sortValue,
    uniqueKey: key.uniqueKey,
  };

  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

function decodeCursor(cursor) {
  if (!cursor) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(cursor, "base64url").toString("utf8")
    );

    if (
      !Number.isInteger(decoded.bucket) ||
      !Number.isFinite(decoded.sortValue) ||
      typeof decoded.uniqueKey !== "string"
    ) {
      throw new Error("Invalid cursor");
    }

    return decoded;
  } catch {
    throw new Error("Invalid timeline cursor.");
  }
}

function buildTimeline({
  activities = [],
  status = "All",
  type = "All",
  limit = 20,
  cursor = null,
}) {
  if (!ALLOWED_FILTER_STATUSES.includes(status)) {
    throw new Error("Invalid timeline status filter.");
  }

  if (!ALLOWED_FILTER_TYPES.includes(type)) {
    throw new Error("Invalid timeline type filter.");
  }

  const pageSize = Number(limit);

  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new Error("Timeline limit must be between 1 and 50.");
  }

  const cursorKey = decodeCursor(cursor);

  let filtered = activities.filter((item) => {
    const matchesStatus =
      status === "All" || item.status === status;

    const matchesType =
      type === "All" || item.type === type;

    return matchesStatus && matchesType;
  });

  filtered.sort(compareItems);

  if (cursorKey) {
    filtered = filtered.filter((item) => {
      const key = getSortKey(item);

      return (
        key.bucket > cursorKey.bucket ||
        (key.bucket === cursorKey.bucket &&
          key.sortValue > cursorKey.sortValue) ||
        (key.bucket === cursorKey.bucket &&
          key.sortValue === cursorKey.sortValue &&
          key.uniqueKey.localeCompare(cursorKey.uniqueKey) > 0)
      );
    });
  }

  const page = filtered.slice(0, pageSize);
  const hasMore = filtered.length > pageSize;

  return {
    items: page,
    hasMore,
    nextCursor:
      hasMore && page.length > 0
        ? encodeCursor(page[page.length - 1])
        : null,
  };
}

module.exports = {
  TIMELINE_TYPES,
  TIMELINE_STATUS,
  getAssessmentTimelineStatus,
  getSubmissionTimelineStatus,
  getMeetingTimelineStatus,
  normalizeTimelineItem,
  buildTimeline,
};
