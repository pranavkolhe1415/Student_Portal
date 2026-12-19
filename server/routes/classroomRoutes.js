const express = require('express');
const {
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
} = require('../controllers/classroomController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect, authorize('Staff', 'Student'));

router.get('/', listClassrooms);
router.post('/', authorize('Staff'), createClassroom);
router.post('/join', authorize('Student'), joinClassroomByCode);
router.get('/todo/list', authorize('Student'), getStudentTodo);

router.get('/assessments/:assessmentId', getAssessmentDetail);
router.post('/assessments/:assessmentId/comments', addClassComment);
router.post('/assessments/:assessmentId/submit', authorize('Student'), upload.array('files', 8), submitAssessmentWork);
router.post('/assessments/:assessmentId/private-comments', addPrivateComment);
router.patch('/submissions/:submissionId/grade', authorize('Staff'), gradeAssessmentSubmission);

router.get('/:id', getClassroomDetail);
router.post('/:id/announcements', authorize('Staff'), upload.array('attachments', 5), postAnnouncement);
router.post('/:id/assessments', authorize('Staff'), upload.array('attachments', 5), createAssessment);

module.exports = router;
