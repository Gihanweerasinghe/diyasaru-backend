// backend/routes/authRoutes.js
const express = require('express');
const router = express.Router();
const { register, login, adminLogin, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/auth');

// User routes
router.post('/register', register);
router.post('/login', login);

// Admin routes
router.post('/admin/login', adminLogin);

// Protected routes
router.get('/me', protect, getMe);

module.exports = router;