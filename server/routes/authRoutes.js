const express = require('express');
const { login, logout, getMe, getDirectory } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post('/login', login);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.get('/directory', protect, getDirectory);

module.exports = router;
