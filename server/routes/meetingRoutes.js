const express = require('express');
const {
  listMeetings,
  checkConflict,
  createMeeting,
  respondRsvp,
  hostRescheduleMeeting,
  resolveReschedule,
  updateMomWorkspace,
  finalizeAndLockMom,
  unlockMom,
} = require('../controllers/meetingController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', listMeetings);
router.get('/check-conflict', authorize('Staff', 'Admin'), checkConflict);
router.post('/', authorize('Staff', 'Admin'), createMeeting);
router.post('/:id/rsvp', authorize('Student', 'Staff'), respondRsvp);
router.put('/:id/reschedule', authorize('Staff', 'Admin'), hostRescheduleMeeting);
router.patch('/:id/reschedule/:requestId', authorize('Staff', 'Admin'), resolveReschedule);
router.patch('/:id/mom', authorize('Staff', 'Admin'), updateMomWorkspace);
router.post('/:id/mom/finalize', authorize('Staff', 'Admin'), finalizeAndLockMom);
router.post('/:id/mom/unlock', authorize('Staff', 'Admin'), unlockMom);

module.exports = router;
