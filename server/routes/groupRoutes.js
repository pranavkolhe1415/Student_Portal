const express = require('express');
const {
  listGroups,
  getGroupWorkspace,
  createGroup,
  submitGroupForVerification,
  respondToInvite,
  verifyOrModifyGroup,
} = require('../controllers/groupController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Admin portal excludes Project Groups (Staff & Student scope only)
router.use(protect, authorize('Staff', 'Student'));

router.get('/', listGroups);
router.get('/:id', getGroupWorkspace);
router.post('/', createGroup);
router.post('/:id/submit', authorize('Student'), submitGroupForVerification);
router.post('/:id/respond-invite', authorize('Student'), respondToInvite);
router.patch('/:id/verify', authorize('Staff'), verifyOrModifyGroup);

module.exports = router;
