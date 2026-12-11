const express = require('express');
const {
  listGroups,
  createGroup,
  submitGroupForVerification,
  respondToInvite,
  verifyOrModifyGroup,
} = require('../controllers/groupController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', listGroups);
router.post('/', authorize('Student', 'Staff', 'Admin'), createGroup);
router.post('/:id/submit', authorize('Student'), submitGroupForVerification);
router.post('/:id/respond-invite', authorize('Student'), respondToInvite);
router.patch('/:id/verify', authorize('Staff', 'Admin'), verifyOrModifyGroup);

module.exports = router;
