const express = require('express');
const {
  listTasks,
  createTask,
  updateTask,
  reviewProposal,
  analyzeTaskWithAI,
} = require('../controllers/taskController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect);

router.get('/', listTasks);
router.post('/', upload.array('attachments', 5), createTask);
router.put('/:id', upload.array('attachments', 5), updateTask);
router.patch('/:id/review', authorize('Staff', 'Admin'), reviewProposal);
router.post('/:id/analyze', analyzeTaskWithAI);

module.exports = router;
