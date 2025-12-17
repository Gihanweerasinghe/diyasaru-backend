// backend/routes/ticketRoutes.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');

// @desc    Get all ticket types
// @route   GET /api/tickets/types
// @access  Public
router.get('/types', async (req, res) => {
    try {
        const [ticketTypes] = await db.query(
            `SELECT ticket_type_id, type_name, description, price, visitor_category, nationality_type 
             FROM ticket_types 
             WHERE is_active = TRUE 
             ORDER BY display_order, price`
        );

        res.json({
            success: true,
            count: ticketTypes.length,
            data: ticketTypes
        });
    } catch (error) {
        console.error('Error fetching ticket types:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching ticket types',
            error: error.message
        });
    }
});

// @desc    Get available dates
// @route   GET /api/tickets/available-dates
// @access  Public
router.get('/available-dates', async (req, res) => {
    try {
        const [dates] = await db.query(
            `SELECT date, max_capacity, current_bookings, available_slots, is_available 
             FROM park_capacity 
             WHERE date >= CURDATE() AND date <= DATE_ADD(CURDATE(), INTERVAL 30 DAY)
             ORDER BY date`
        );

        res.json({
            success: true,
            count: dates.length,
            data: dates
        });
    } catch (error) {
        console.error('Error fetching available dates:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching available dates',
            error: error.message
        });
    }
});

// @desc    Check capacity for specific date
// @route   GET /api/tickets/check-capacity/:date
// @access  Public
router.get('/check-capacity/:date', async (req, res) => {
    try {
        const { date } = req.params;
        
        const [capacity] = await db.query(
            `SELECT date, max_capacity, current_bookings, available_slots, is_available 
             FROM park_capacity 
             WHERE date = ?`,
            [date]
        );

        if (capacity.length === 0) {
            // Create default capacity if not exists
            await db.query(
                'INSERT INTO park_capacity (date, max_capacity, current_bookings) VALUES (?, 1000, 0)',
                [date]
            );
            
            return res.json({
                success: true,
                data: {
                    date,
                    max_capacity: 1000,
                    current_bookings: 0,
                    available_slots: 1000,
                    is_available: true
                }
            });
        }

        res.json({
            success: true,
            data: capacity[0]
        });
    } catch (error) {
        console.error('Error checking capacity:', error);
        res.status(500).json({
            success: false,
            message: 'Error checking capacity',
            error: error.message
        });
    }
});

module.exports = router;