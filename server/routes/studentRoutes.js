
const express = require('express');

const {
  getStudentTimeline,
} = require('../controllers/studentController');

const {
  protect,
  authorize,
} = require('../middleware/auth');

const router = express.Router();

// Only authenticated Student accounts can access this route.
router.use(protect, authorize('Student'));

// GET /api/student/timeline
router.get('/timeline', getStudentTimeline);

module.exports = router;
