// backend/routes/bookingRoutes.js
const express = require('express');
const router = express.Router();
const { 
    createBooking, 
    getMyBookings, 
    getBookingById, 
    cancelBooking 
} = require('../controllers/bookingController');
const { protect } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

router.post('/', createBooking);
router.get('/my-bookings', getMyBookings);
router.get('/:id', getBookingById);
router.put('/:id/cancel', cancelBooking);

module.exports = router;