const express = require('express');
const {
  listSubmissions,
  uploadDeliverable,
  evaluateSubmission,
  unlockEvaluation,
} = require('../controllers/submissionController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

// Admin portal excludes Submissions & Grades (Staff & Student scope only)
router.use(protect, authorize('Staff', 'Student'));

router.get('/', listSubmissions);
router.post('/:taskId/upload', authorize('Student'), upload.array('files', 8), uploadDeliverable);
router.patch('/:id/evaluate', authorize('Staff'), evaluateSubmission);
router.patch('/:id/unlock', authorize('Staff'), unlockEvaluation);

module.exports = router;
