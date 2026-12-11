const express = require('express');
const { login, getMe, getDirectory } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/login', login);
router.get('/me', protect, getMe);
router.get('/directory', protect, getDirectory);

module.exports = router;
