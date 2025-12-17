// backend/routes/adminRoutes.js
const express = require('express');
const router = express.Router();
const {
    getDashboardStats,
    getAllBookings,
    getTodayBookings,
    verifyQRCode,
    getRevenueReport,
    updateCapacity
} = require('../controllers/adminController');
const { protect, staffOnly, adminOnly } = require('../middleware/auth');

// All routes require authentication and staff/admin privileges
router.use(protect);
router.use(staffOnly);

// Dashboard
router.get('/dashboard/stats', getDashboardStats);

// Bookings
router.get('/bookings', getAllBookings);
router.get('/bookings/today', getTodayBookings);

// QR Verification
router.post('/verify-qr', verifyQRCode);

// Reports
router.get('/reports/revenue', getRevenueReport);

// Capacity Management (Admin only)
router.put('/capacity/:date', adminOnly, updateCapacity);

module.exports = router;