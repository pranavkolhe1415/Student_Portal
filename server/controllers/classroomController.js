const Classroom = require('../models/Classroom');
const Assessment = require('../models/Assessment');
const AssessmentSubmission = require('../models/AssessmentSubmission');
const { persistUploadedFiles } = require('../services/storageService');
const { notifyUsers } = require('../services/notificationService');

async function generateUniqueJoiningCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    const exists = await Classroom.exists({ joiningCode: code });
    if (!exists) return code;
  }
  return `CLS${Date.now().toString().slice(-4)}`;
}

async function listClassrooms(req, res, next) {
  try {
    const filter =
      req.user.role === 'Staff'
        ? { teacher: req.user._id }
        : { enrolledStudents: req.user._id };

    const classrooms = await Classroom.find(filter)
      .populate('teacher', 'name email department designation avatarColor')
      .populate('enrolledStudents', 'name email rollNumber batch avatarColor')
      .sort({ createdAt: -1 });

    const classroomIds = classrooms.map((c) => c._id);
    const assessmentCounts = await Assessment.aggregate([
      { $match: { classroom: { $in: classroomIds } } },
      { $group: { _id: '$classroom', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(assessmentCounts.map((r) => [r._id.toString(), r.count]));

    const enriched = classrooms.map((c) => {
      const obj = c.toObject();
      obj.assessmentCount = countMap.get(c._id.toString()) || 0;
      return obj;
    });

    res.json({ classrooms: enriched });
  } catch (err) {
    next(err);
  }
}

async function createClassroom(req, res, next) {
  try {
    const { subjectName, section, description = '' } = req.body;
    if (!subjectName?.trim() || !section?.trim()) {
      return res.status(400).json({ message: 'Subject name and section are required.' });
    }

    const joiningCode = await generateUniqueJoiningCode();
    const classroom = await Classroom.create({
      subjectName: subjectName.trim(),
      section: section.trim(),
      description: description.trim(),
      joiningCode,
      teacher: req.user._id,
      enrolledStudents: [],
      announcements: [],
    });

    const populated = await Classroom.findById(classroom._id)
      .populate('teacher', 'name email department designation avatarColor')
      .populate('enrolledStudents', 'name email rollNumber batch avatarColor');

    res.status(201).json({ classroom: populated });
  } catch (err) {
    next(err);
  }
}

async function joinClassroomByCode(req, res, next) {
  try {
    const rawCode = String(req.body?.joiningCode || '').trim().toUpperCase();
    if (!rawCode) {
      return res.status(400).json({ message: 'Please enter a valid Classroom Joining Code.' });
    }

    const classroom = await Classroom.findOne({ joiningCode: rawCode });
    if (!classroom) {
      return res.status(404).json({ message: `No classroom found with code "${rawCode}".` });
    }

    const alreadyEnrolled = classroom.enrolledStudents.some(
      (id) => id.toString() === req.user._id.toString()
    );
    if (!alreadyEnrolled) {
      classroom.enrolledStudents.push(req.user._id);
      await classroom.save();

      // Create 'Assigned' submission trackers for existing assessments
      const existingAssessments = await Assessment.find({ classroom: classroom._id }).select('_id');
      for (const a of existingAssessments) {
        await AssessmentSubmission.updateOne(
          { assessment: a._id, student: req.user._id },
          {
            $setOnInsert: {
              assessment: a._id,
              classroom: classroom._id,
              student: req.user._id,
              status: 'Assigned',
            },
          },
          { upsert: true }
        );
      }

      await notifyUsers({
        recipients: [classroom.teacher],
        sender: req.user._id,
        type: 'SYSTEM',
        title: 'Student Joined Classroom',
        message: `${req.user.name} joined "${classroom.subjectName}" (${classroom.section}) using code ${rawCode}.`,
        link: `/classroom/${classroom._id}`,
      });
    }

    const populated = await Classroom.findById(classroom._id)
      .populate('teacher', 'name email department designation avatarColor')
      .populate('enrolledStudents', 'name email rollNumber batch avatarColor');

    res.json({
      classroom: populated,
      message: alreadyEnrolled
        ? `You are already enrolled in "${classroom.subjectName}".`
        : `Successfully joined "${classroom.subjectName}"!`,
    });
  } catch (err) {
    next(err);
  }
}

async function verifyClassroomAccess(classroomId, user) {
  const classroom = await Classroom.findById(classroomId)
    .populate('teacher', 'name email department designation avatarColor')
    .populate('enrolledStudents', 'name email rollNumber batch avatarColor');

  if (!classroom) return { error: { status: 404, message: 'Classroom not found.' } };

  const uid = user._id.toString();
  if (user.role === 'Staff' && classroom.teacher._id.toString() !== uid) {
    return { error: { status: 403, message: 'Access denied. You do not own this classroom.' } };
  }
  if (user.role === 'Student' && !classroom.enrolledStudents.some((s) => s._id.toString() === uid)) {
    return { error: { status: 403, message: 'Access denied. You are not enrolled in this classroom.' } };
  }
  return { classroom };
}

async function getClassroomDetail(req, res, next) {
  try {
    const { classroom, error } = await verifyClassroomAccess(req.params.id, req.user);
    if (error) return res.status(error.status).json({ message: error.message });

    const assessments = await Assessment.find({ classroom: classroom._id })
      .populate('teacher', 'name email avatarColor')
      .sort({ createdAt: -1 });

    const assessmentIds = assessments.map((a) => a._id);
    let enrichedAssessments;

    if (req.user.role === 'Student') {
      const mySubs = await AssessmentSubmission.find({
        assessment: { $in: assessmentIds },
        student: req.user._id,
      });
      const subMap = new Map(mySubs.map((s) => [s.assessment.toString(), s]));
      enrichedAssessments = assessments.map((a) => {
        const obj = a.toObject();
        const sub = subMap.get(a._id.toString());
        const status = sub?.status || 'Assigned';
        const isMissing = status === 'Assigned' && new Date() > new Date(a.dueDate);
        obj.mySubmission = sub || null;
        obj.computedStatus = isMissing ? 'Missing' : status;
        return obj;
      });
    } else {
      const allSubs = await AssessmentSubmission.find({ assessment: { $in: assessmentIds } }).select('assessment status');
      enrichedAssessments = assessments.map((a) => {
        const obj = a.toObject();
        const subsForA = allSubs.filter((s) => s.assessment.toString() === a._id.toString());
        obj.totalEnrolled = classroom.enrolledStudents.length;
        obj.turnedInCount = subsForA.filter((s) => ['Turned In', 'Graded'].includes(s.status)).length;
        obj.gradedCount = subsForA.filter((s) => s.status === 'Graded').length;
        return obj;
      });
    }

    res.json({ classroom, assessments: enrichedAssessments });
  } catch (err) {
    next(err);
  }
}

async function postAnnouncement(req, res, next) {
  try {
    const { classroom, error } = await verifyClassroomAccess(req.params.id, req.user);
    if (error) return res.status(error.status).json({ message: error.message });
    if (req.user.role !== 'Staff') {
      return res.status(403).json({ message: 'Only the classroom teacher can post announcements.' });
    }

    const { title, body } = req.body;
    if (!title?.trim() || !body?.trim()) {
      return res.status(400).json({ message: 'Announcement title and content are required.' });
    }

    const attachments = await persistUploadedFiles(req.files || [], 'classroom');
    classroom.announcements.unshift({
      title: title.trim(),
      body: body.trim(),
      author: req.user._id,
      authorName: req.user.name,
      attachments,
    });
    await classroom.save();

    if (classroom.enrolledStudents.length > 0) {
      await notifyUsers({
        recipients: classroom.enrolledStudents.map((s) => s._id),
        sender: req.user._id,
        type: 'TASK',
        title: `New Material in ${classroom.subjectName}`,
        message: `${req.user.name} posted "${title.trim()}".`,
        link: `/classroom/${classroom._id}`,
      });
    }

    res.status(201).json({ classroom });
  } catch (err) {
    next(err);
  }
}

async function createAssessment(req, res, next) {
  try {
    const { classroom, error } = await verifyClassroomAccess(req.params.id, req.user);
    if (error) return res.status(error.status).json({ message: error.message });
    if (req.user.role !== 'Staff') {
      return res.status(403).json({ message: 'Only the classroom teacher can create assessments.' });
    }

    const { title, instructions = '', dueDate, maxPoints = 100 } = req.body;
    if (!title?.trim() || !dueDate) {
      return res.status(400).json({ message: 'Assessment title and due date are required.' });
    }

    const attachments = await persistUploadedFiles(req.files || [], 'classroom');
    const assessment = await Assessment.create({
      classroom: classroom._id,
      teacher: req.user._id,
      title: title.trim(),
      instructions: instructions.trim(),
      dueDate: new Date(dueDate),
      maxPoints: Number(maxPoints) || 100,
      attachments,
    });

    // Initialize Assigned submission records for all currently enrolled students
    for (const stu of classroom.enrolledStudents) {
      await AssessmentSubmission.updateOne(
        { assessment: assessment._id, student: stu._id },
        {
          $setOnInsert: {
            assessment: assessment._id,
            classroom: classroom._id,
            student: stu._id,
            status: 'Assigned',
          },
        },
        { upsert: true }
      );
    }

    if (classroom.enrolledStudents.length > 0) {
      await notifyUsers({
        recipients: classroom.enrolledStudents.map((s) => s._id),
        sender: req.user._id,
        type: 'TASK',
        title: `New Assignment: ${assessment.title}`,
        message: `${req.user.name} posted "${assessment.title}" in ${classroom.subjectName} (Due ${new Date(assessment.dueDate).toLocaleDateString()}).`,
        link: `/todo`,
      });
    }

    const populated = await Assessment.findById(assessment._id).populate('teacher', 'name email avatarColor');
    res.status(201).json({ assessment: populated });
  } catch (err) {
    next(err);
  }
}

async function getStudentTodo(req, res, next) {
  try {
    const { classroomId } = req.query;
    const myClassrooms = await Classroom.find({ enrolledStudents: req.user._id })
      .populate('teacher', 'name email')
      .select('subjectName section joiningCode teacher');

    const myClassroomIds = myClassrooms.map((c) => c._id);
    const filterClassroomIds =
      classroomId && classroomId !== 'All'
        ? myClassroomIds.filter((id) => id.toString() === classroomId)
        : myClassroomIds;

    const assessments = await Assessment.find({ classroom: { $in: filterClassroomIds } })
      .populate('classroom', 'subjectName section joiningCode')
      .populate('teacher', 'name email avatarColor')
      .sort({ dueDate: 1 });

    const subs = await AssessmentSubmission.find({
      assessment: { $in: assessments.map((a) => a._id) },
      student: req.user._id,
    });
    const subMap = new Map(subs.map((s) => [s.assessment.toString(), s]));

    const now = new Date();
    const items = assessments.map((a) => {
      const sub = subMap.get(a._id.toString());
      const status = sub?.status || 'Assigned';
      const isDone = status === 'Turned In' || status === 'Graded';
      const isMissing = !isDone && now > new Date(a.dueDate);
      const todoBucket = isDone ? 'Done' : isMissing ? 'Missing' : 'Assigned';

      return {
        assessment: a,
        submission: sub || null,
        status: isMissing ? 'Missing' : status,
        todoBucket,
      };
    });

    res.json({ items, classrooms: myClassrooms });
  } catch (err) {
    next(err);
  }
}

async function getAssessmentDetail(req, res, next) {
  try {
    const assessment = await Assessment.findById(req.params.assessmentId)
      .populate('classroom', 'subjectName section joiningCode enrolledStudents teacher')
      .populate('teacher', 'name email department avatarColor');

    if (!assessment) return res.status(404).json({ message: 'Assessment not found.' });

    const uid = req.user._id.toString();
    if (req.user.role === 'Staff' && assessment.teacher._id.toString() !== uid) {
      return res.status(403).json({ message: 'Access denied to this assessment.' });
    }
    if (
      req.user.role === 'Student' &&
      !assessment.classroom.enrolledStudents.some((s) => s.toString() === uid)
    ) {
      return res.status(403).json({ message: 'Access denied. You are not enrolled in this classroom.' });
    }

    if (req.user.role === 'Student') {
      let mySubmission = await AssessmentSubmission.findOne({
        assessment: assessment._id,
        student: req.user._id,
      });
      if (!mySubmission) {
        mySubmission = await AssessmentSubmission.create({
          assessment: assessment._id,
          classroom: assessment.classroom._id,
          student: req.user._id,
          status: 'Assigned',
        });
      }
      const isMissing = mySubmission.status === 'Assigned' && new Date() > new Date(assessment.dueDate);
      return res.json({
        assessment,
        mySubmission,
        computedStatus: isMissing ? 'Missing' : mySubmission.status,
      });
    }

    // Teacher sees submissions for all enrolled students in their classroom
    const submissions = await AssessmentSubmission.find({ assessment: assessment._id })
      .populate('student', 'name email rollNumber batch avatarColor')
      .sort({ turnedInAt: -1, createdAt: 1 });

    const enrichedSubs = submissions.map((s) => {
      const obj = s.toObject();
      const isMissing = obj.status === 'Assigned' && new Date() > new Date(assessment.dueDate);
      obj.computedStatus = isMissing ? 'Missing' : obj.status;
      return obj;
    });

    res.json({ assessment, submissions: enrichedSubs });
  } catch (err) {
    next(err);
  }
}

async function addClassComment(req, res, next) {
  try {
    const { text } = req.body;
    if (!text?.trim()) return res.status(400).json({ message: 'Comment text is required.' });

    const assessment = await Assessment.findById(req.params.assessmentId).populate('classroom', 'enrolledStudents teacher');
    if (!assessment) return res.status(404).json({ message: 'Assessment not found.' });

    const uid = req.user._id.toString();
    const isOwner = req.user.role === 'Staff' && assessment.teacher.toString() === uid;
    const isEnrolled = req.user.role === 'Student' && assessment.classroom.enrolledStudents.some((s) => s.toString() === uid);
    if (!isOwner && !isEnrolled) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    assessment.classComments.push({
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      text: text.trim(),
    });
    await assessment.save();

    res.status(201).json({ classComments: assessment.classComments });
  } catch (err) {
    next(err);
  }
}

async function submitAssessmentWork(req, res, next) {
  try {
    const assessment = await Assessment.findById(req.params.assessmentId).populate('classroom', 'enrolledStudents subjectName');
    if (!assessment) return res.status(404).json({ message: 'Assessment not found.' });

    const uid = req.user._id.toString();
    if (!assessment.classroom.enrolledStudents.some((s) => s.toString() === uid)) {
      return res.status(403).json({ message: 'You are not enrolled in this classroom.' });
    }

    let submission = await AssessmentSubmission.findOne({
      assessment: assessment._id,
      student: req.user._id,
    });
    if (!submission) {
      submission = new AssessmentSubmission({
        assessment: assessment._id,
        classroom: assessment.classroom._id,
        student: req.user._id,
        status: 'Assigned',
      });
    }

    const uploadedFiles = await persistUploadedFiles(req.files || [], 'classroom-submissions');
    if (uploadedFiles.length > 0) {
      submission.files.push(...uploadedFiles);
    }

    const action = req.body?.action || 'turn-in';
    if (action !== 'attach') {
      submission.status = 'Turned In';
      submission.turnedInAt = new Date();

      await notifyUsers({
        recipients: [assessment.teacher],
        sender: req.user._id,
        type: 'SUBMISSION',
        title: 'Assessment Turned In',
        message: `${req.user.name} turned in "${assessment.title}" (${assessment.classroom.subjectName}).`,
        link: `/classroom/${assessment.classroom._id}`,
      });
    }

    await submission.save();
    res.json({ submission, computedStatus: submission.status });
  } catch (err) {
    next(err);
  }
}

async function addPrivateComment(req, res, next) {
  try {
    const { text, studentId } = req.body;
    if (!text?.trim()) return res.status(400).json({ message: 'Comment text is required.' });

    const assessment = await Assessment.findById(req.params.assessmentId).populate('classroom', 'enrolledStudents');
    if (!assessment) return res.status(404).json({ message: 'Assessment not found.' });

    const uid = req.user._id.toString();
    let targetStudentId = uid;

    if (req.user.role === 'Staff') {
      if (assessment.teacher.toString() !== uid) {
        return res.status(403).json({ message: 'Access denied.' });
      }
      if (!studentId) return res.status(400).json({ message: 'studentId is required for teacher private comments.' });
      targetStudentId = studentId;
    } else if (!assessment.classroom.enrolledStudents.some((s) => s.toString() === uid)) {
      return res.status(403).json({ message: 'Access denied.' });
    }

    let submission = await AssessmentSubmission.findOne({
      assessment: assessment._id,
      student: targetStudentId,
    });
    if (!submission) {
      submission = new AssessmentSubmission({
        assessment: assessment._id,
        classroom: assessment.classroom._id,
        student: targetStudentId,
        status: 'Assigned',
      });
    }

    submission.privateComments.push({
      author: req.user._id,
      authorName: req.user.name,
      authorRole: req.user.role,
      text: text.trim(),
    });
    await submission.save();

    const notifyRecipient = req.user.role === 'Staff' ? targetStudentId : assessment.teacher;
    await notifyUsers({
      recipients: [notifyRecipient],
      sender: req.user._id,
      type: 'SUBMISSION',
      title: `Private Comment on ${assessment.title}`,
      message: `${req.user.name}: "${text.trim().slice(0, 100)}"`,
      link: req.user.role === 'Staff' ? `/todo` : `/classroom/${assessment.classroom._id}`,
    });

    res.status(201).json({ privateComments: submission.privateComments });
  } catch (err) {
    next(err);
  }
}

async function gradeAssessmentSubmission(req, res, next) {
  try {
    const { marks, feedback = '' } = req.body;
    const submission = await AssessmentSubmission.findById(req.params.submissionId).populate('assessment');
    if (!submission) return res.status(404).json({ message: 'Submission not found.' });

    if (submission.assessment.teacher.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the classroom teacher can grade this submission.' });
    }

    const maxPts = submission.assessment.maxPoints || 100;
    const numMarks = Number(marks);
    if (marks === '' || marks === null || marks === undefined || Number.isNaN(numMarks) || numMarks < 0 || numMarks > maxPts) {
      return res.status(400).json({ message: `Marks must be between 0 and ${maxPts}.` });
    }

    submission.marks = numMarks;
    submission.feedback = feedback.trim();
    submission.status = 'Graded';
    submission.gradedAt = new Date();
    await submission.save();

    await notifyUsers({
      recipients: [submission.student],
      sender: req.user._id,
      type: 'EVALUATION',
      title: `Assessment Graded (${numMarks}/${maxPts})`,
      message: `${req.user.name} graded "${submission.assessment.title}".`,
      link: '/todo',
    });

    const populated = await AssessmentSubmission.findById(submission._id).populate(
      'student',
      'name email rollNumber batch avatarColor'
    );
    res.json({ submission: populated });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listClassrooms,
  createClassroom,
  joinClassroomByCode,
  getClassroomDetail,
  postAnnouncement,
  createAssessment,
  getStudentTodo,
  getAssessmentDetail,
  addClassComment,
  submitAssessmentWork,
  addPrivateComment,
  gradeAssessmentSubmission,
};
