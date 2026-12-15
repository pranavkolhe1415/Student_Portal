const express = require('express');
const {
  getOverview,
  listUsers,
  createUser,
  updateUser,
  toggleUserActive,
  deleteUser,
  bulkUploadCsv,
  mapMentorToStudents,
} = require('../controllers/adminController');
const { protect, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

const router = express.Router();

router.use(protect, authorize('Admin'));

router.get('/overview', getOverview);
router.get('/users', listUsers);
router.post('/users', createUser);
router.put('/users/:id', updateUser);
router.patch('/users/:id/toggle-active', toggleUserActive);
router.delete('/users/:id', deleteUser);
router.post('/users/bulk-csv', upload.single('file'), bulkUploadCsv);
router.post('/mentor-mapping', mapMentorToStudents);

module.exports = router;
