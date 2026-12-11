const express = require('express');
const {
  listMeetings,
  createMeeting,
  respondRsvp,
  resolveReschedule,
  updateMomWorkspace,
  aiSummarizeMom,
  finalizeAndLockMom,
} = require('../controllers/meetingController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', listMeetings);
router.post('/', authorize('Staff', 'Admin'), createMeeting);
router.post('/:id/rsvp', authorize('Student'), respondRsvp);
router.patch('/:id/reschedule/:requestId', authorize('Staff', 'Admin'), resolveReschedule);
router.patch('/:id/mom', updateMomWorkspace);
router.post('/:id/mom/ai-summarize', aiSummarizeMom);
router.post('/:id/mom/finalize', authorize('Staff', 'Admin'), finalizeAndLockMom);

module.exports = router;
