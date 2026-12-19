
const Classroom = require('../models/Classroom');
const Assessment = require('../models/Assessment');
const AssessmentSubmission = require('../models/AssessmentSubmission');
const Submission = require('../models/Submission');
const Group = require('../models/Group');
const Meeting = require('../models/Meeting');

const {
  getAssessmentTimelineStatus,
  getSubmissionTimelineStatus,
  getMeetingTimelineStatus,
  normalizeTimelineItem,
  buildTimeline,
} = require('../services/timelineService');

const VALID_STATUSES = [
  'All',
  'Upcoming',
  'Overdue',
  'Completed',
];

const VALID_TYPES = [
  'All',
  'Assessment',
  'Submission',
  'Meeting',
];

const getStudentTimeline = async (req, res, next) => {
  try {
    const {
      status = 'All',
      type = 'All',
      cursor = null,
    } = req.query;

    const limit = Number(req.query.limit ?? 20);

    // Validate request parameters.
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        message: 'Invalid status filter.',
      });
    }

    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({
        message: 'Invalid activity type filter.',
      });
    }

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        message: 'Limit must be an integer between 1 and 50.',
      });
    }

    if (
      cursor !== null &&
      (
        typeof cursor !== 'string' ||
        cursor.length > 2048
      )
    ) {
      return res.status(400).json({
        message: 'Invalid cursor.',
      });
    }

    const studentId = req.user._id;
    const now = new Date();

    // ------------------------------------------------
    // 1. Find student's classrooms and group membership.
    // ------------------------------------------------

    const [classrooms, groups] = await Promise.all([
      Classroom.find({
        enrolledStudents: studentId,
      })
        .select('_id')
        .lean(),

      Group.find({
        members: studentId,
      })
        .select('_id name')
        .lean(),
    ]);

    const classroomIds = classrooms.map(
      (classroom) => classroom._id
    );

    const groupIds = groups.map(
      (group) => group._id
    );

    const activities = [];

    // ------------------------------------------------
    // 2. Assessments.
    // ------------------------------------------------

    if (classroomIds.length > 0) {
      const assessments = await Assessment.find({
        classroom: {
          $in: classroomIds,
        },
      })
        .select(
          '_id title dueDate maxPoints createdAt'
        )
        .lean();

      const assessmentIds = assessments.map(
        (assessment) => assessment._id
      );

      const assessmentSubmissions = assessmentIds.length
        ? await AssessmentSubmission.find({
            assessment: {
              $in: assessmentIds,
            },
            student: studentId,
          })
            .select(
              '_id assessment status turnedInAt gradedAt createdAt updatedAt'
            )
            .lean()
        : [];

      const submissionMap = new Map(
        assessmentSubmissions.map((submission) => [
          String(submission.assessment),
          submission,
        ])
      );

      for (const assessment of assessments) {
        const studentSubmission = submissionMap.get(
          String(assessment._id)
        );

        // Correct service signature:
        // getAssessmentTimelineStatus(submission, dueDate, now)
        const itemStatus = getAssessmentTimelineStatus(
          studentSubmission || null,
          assessment.dueDate,
          now
        );

        const activityAt =
          studentSubmission?.gradedAt ||
          studentSubmission?.turnedInAt ||
          studentSubmission?.updatedAt ||
          studentSubmission?.createdAt ||
          assessment.createdAt ||
          assessment.dueDate;

        if (!activityAt) continue;

        activities.push(
          normalizeTimelineItem({
            id: `assessment:${assessment._id}`,
            type: 'Assessment',
            title: assessment.title,
            status: itemStatus,
            activityAt,
            deadline: assessment.dueDate,
            link: `/assessments/${assessment._id}`,
            metadata: {
              maxPoints: assessment.maxPoints,
            },
          })
        );
      }
    }

    // ------------------------------------------------
    // 3. Project submissions.
    // ------------------------------------------------

    const submissionConditions = [
      {
        student: studentId,
      },
    ];

    if (groupIds.length > 0) {
      submissionConditions.push({
        group: {
          $in: groupIds,
        },
      });
    }

    const submissions = await Submission.find({
      $or: submissionConditions,
    })
      .select(
        '_id task student group status versions.versionNumber latestSubmittedAt evaluatedAt createdAt updatedAt'
      )
      .populate({
        path: 'task',
        select: 'title deadline mode',
      })
      .populate({
        path: 'group',
        select: 'name',
      })
      .lean();

    for (const submission of submissions) {
      if (!submission.task) continue;

      // Correct service signature:
      // getSubmissionTimelineStatus(submission, deadline, now)
      const itemStatus = getSubmissionTimelineStatus(
        submission,
        submission.task.deadline,
        now
      );

      const activityAt =
        submission.evaluatedAt ||
        submission.latestSubmittedAt ||
        submission.updatedAt ||
        submission.createdAt ||
        submission.task.deadline;

      if (!activityAt) continue;

      activities.push(
        normalizeTimelineItem({
          id: `submission:${submission._id}`,
          type: 'Submission',
          title:
            submission.task.title ||
            'Project submission',
          status: itemStatus,
          activityAt,
          deadline: submission.task.deadline,
          link: '/submissions',
          metadata: {
            mode: submission.task.mode || null,
            groupName: submission.group?.name || null,
          },
        })
      );
    }

    // ------------------------------------------------
    // 4. Student meetings.
    // ------------------------------------------------

    const meetings = await Meeting.find({
      meetingType: 'STAFF_STUDENT',
      'attendees.user': studentId,
    })
      .select(
        '_id title subject scheduledAt durationMinutes status mom.momLocked createdAt'
      )
      .lean();

    for (const meeting of meetings) {
      const itemStatus = getMeetingTimelineStatus(
        meeting,
        now
      );

      const activityAt =
        meeting.scheduledAt ||
        meeting.createdAt;

      if (!activityAt) continue;

      activities.push(
        normalizeTimelineItem({
          id: `meeting:${meeting._id}`,
          type: 'Meeting',
          title: meeting.title || 'Student meeting',
          status: itemStatus,
          activityAt,
          deadline: meeting.scheduledAt,
          link: '/meetings',
          metadata: {
            subject: meeting.subject || null,
            durationMinutes:
              meeting.durationMinutes || null,
          },
        })
      );
    }

    // ------------------------------------------------
    // 5. Apply filters, ordering and pagination.
    // ------------------------------------------------

    const result = buildTimeline({
      activities,
      status,
      type,
      limit,
      cursor,
    });

    return res.status(200).json(result);

  } catch (error) {
    if (
      error.message &&
      (
        error.message.toLowerCase().includes('cursor') ||
        error.message.toLowerCase().includes('filter') ||
        error.message.toLowerCase().includes('limit')
      )
    ) {
      return res.status(400).json({
        message: error.message,
      });
    }

    next(error);
  }
};

module.exports = {
  getStudentTimeline,
};
