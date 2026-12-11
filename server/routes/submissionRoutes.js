const express = require('express');
const {
  listSubmissions,
  uploadDeliverable,
  evaluateSubmission,
} = require('../controllers/submissionController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect);

router.get('/', listSubmissions);
router.post('/:taskId/upload', authorize('Student'), upload.array('files', 8), uploadDeliverable);
router.patch('/:id/evaluate', authorize('Staff', 'Admin'), evaluateSubmission);

module.exports = router;
