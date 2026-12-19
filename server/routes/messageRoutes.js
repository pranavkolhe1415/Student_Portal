const express = require('express');
const {
  getUnreadCount,
  listThreads,
  getThreadMessages,
  createThread,
  sendMessage,
} = require('../controllers/messageController');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(protect, authorize('Admin', 'Staff'));

router.get('/unread-count', getUnreadCount);
router.get('/threads', listThreads);
router.post('/threads', createThread);
router.get('/threads/:threadId', getThreadMessages);
router.post('/threads/:threadId/messages', sendMessage);

module.exports = router;
