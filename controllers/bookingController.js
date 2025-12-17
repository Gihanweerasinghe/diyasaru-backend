// backend/controllers/bookingController.js - COMPLETE FIXED VERSION
const db = require('../config/database');
const QRCode = require('qrcode');
const path = require('path');
const fs = require('fs').promises;
const { sendBookingConfirmation } = require('../utils/emailService');

// Generate unique booking reference
const generateBookingReference = async () => {
    const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    const reference = `DP${date}${random}`;
    
    // Check if exists
    const [existing] = await db.query('SELECT booking_id FROM bookings WHERE booking_reference = ?', [reference]);
    if (existing.length > 0) {
        return generateBookingReference(); // Recursive if duplicate
    }
    return reference;
};

// @desc    Create new booking
// @route   POST /api/bookings
// @access  Private
exports.createBooking = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { visitDate, tickets, paymentMethod, specialRequests } = req.body;
        const userId = req.user.id;

        // Validate input
        if (!visitDate || !tickets || tickets.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Visit date and tickets are required'
            });
        }

        // Calculate total amount and visitors
        let totalAmount = 0;
        let totalVisitors = 0;

        for (const ticket of tickets) {
            const [ticketType] = await connection.query(
                'SELECT price FROM ticket_types WHERE ticket_type_id = ?',
                [ticket.ticketTypeId]
            );

            if (ticketType.length === 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Invalid ticket type: ${ticket.ticketTypeId}`
                });
            }

            const subtotal = parseFloat(ticketType[0].price) * ticket.quantity;
            totalAmount += subtotal;
            totalVisitors += ticket.quantity;
        }

        // Check capacity
        const [capacity] = await connection.query(
            'SELECT max_capacity, current_bookings, is_available FROM park_capacity WHERE date = ?',
            [visitDate]
        );

        if (capacity.length > 0 && !capacity[0].is_available) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Booking not available for this date'
            });
        }

        if (capacity.length > 0 && (capacity[0].current_bookings + totalVisitors) > capacity[0].max_capacity) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Not enough capacity available for this date'
            });
        }

        // Generate booking reference
        const bookingReference = await generateBookingReference();

        // Create booking
        const [bookingResult] = await connection.query(
            `INSERT INTO bookings (
                user_id, booking_reference, visit_date, total_visitors, total_amount, 
                payment_method, payment_status, booking_status, special_requests
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId, 
                bookingReference, 
                visitDate, 
                totalVisitors, 
                totalAmount, 
                paymentMethod || 'counter',
                paymentMethod === 'online' ? 'pending' : 'paid',
                'confirmed',
                specialRequests || null
            ]
        );

        const bookingId = bookingResult.insertId;

        // Insert booking items
        for (const ticket of tickets) {
            const [ticketType] = await connection.query(
                'SELECT price FROM ticket_types WHERE ticket_type_id = ?',
                [ticket.ticketTypeId]
            );

            await connection.query(
                `INSERT INTO booking_items (booking_id, ticket_type_id, quantity, unit_price) 
                 VALUES (?, ?, ?, ?)`,
                [bookingId, ticket.ticketTypeId, ticket.quantity, ticketType[0].price]
            );
        }

        // Generate QR code
        const qrData = JSON.stringify({
            bookingId: bookingId,
            reference: bookingReference,
            visitDate: visitDate,
            visitors: totalVisitors
        });

        const qrCodeDir = path.join(__dirname, '..', 'uploads', 'qrcodes');
        await fs.mkdir(qrCodeDir, { recursive: true });
        
        const qrCodePath = `qrcodes/${bookingReference}.png`;
        const fullQrPath = path.join(__dirname, '..', 'uploads', qrCodePath);
        
        await QRCode.toFile(fullQrPath, qrData);

        // Update booking with QR code path
        await connection.query(
            'UPDATE bookings SET qr_code_path = ?, qr_code_data = ? WHERE booking_id = ?',
            [qrCodePath, qrData, bookingId]
        );

        // Update capacity
        await connection.query(
            `INSERT INTO park_capacity (date, max_capacity, current_bookings)
             VALUES (?, 1000, ?)
             ON DUPLICATE KEY UPDATE current_bookings = current_bookings + ?`,
            [visitDate, totalVisitors, totalVisitors]
        );

        await connection.commit();

        // Fetch complete booking details
        const [booking] = await connection.query(
            `SELECT b.*, 
                    u.first_name, u.last_name, u.email, u.phone_number
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             WHERE b.booking_id = ?`,
            [bookingId]
        );

        const [items] = await connection.query(
            `SELECT bi.*, tt.type_name, tt.visitor_category, tt.nationality_type
             FROM booking_items bi
             JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE bi.booking_id = ?`,
            [bookingId]
        );

        // Send email notification (don't fail booking if email fails)
        try {
            console.log('📧 Sending booking confirmation email...');
            await sendBookingConfirmation(booking[0], items);
            await connection.query(
                'UPDATE bookings SET notification_sent = TRUE WHERE booking_id = ?',
                [bookingId]
            );
            console.log('✅ Email sent successfully!');
        } catch (emailError) {
            console.error('❌ Email sending failed (booking still created):', emailError.message);
            // Don't fail the booking if email fails
        }

        res.status(201).json({
            success: true,
            message: 'Booking created successfully',
            data: {
                ...booking[0],
                items: items
            }
        });

    } catch (error) {
        await connection.rollback();
        console.error('Create booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error creating booking',
            error: error.message
        });
    } finally {
        connection.release();
    }
};

// @desc    Get user bookings
// @route   GET /api/bookings/my-bookings
// @access  Private
exports.getMyBookings = async (req, res) => {
    try {
        const userId = req.user.id;

        const [bookings] = await db.query(
            `SELECT b.*, 
                    GROUP_CONCAT(
                        CONCAT(tt.type_name, ' x', bi.quantity) 
                        SEPARATOR ', '
                    ) as ticket_summary
             FROM bookings b
             LEFT JOIN booking_items bi ON b.booking_id = bi.booking_id
             LEFT JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE b.user_id = ?
             GROUP BY b.booking_id
             ORDER BY b.created_at DESC`,
            [userId]
        );

        res.json({
            success: true,
            count: bookings.length,
            data: bookings
        });

    } catch (error) {
        console.error('Get bookings error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching bookings',
            error: error.message
        });
    }
};

// @desc    Get booking by ID
// @route   GET /api/bookings/:id
// @access  Private
exports.getBookingById = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const [booking] = await db.query(
            `SELECT b.*, u.first_name, u.last_name, u.email, u.phone_number
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             WHERE b.booking_id = ? AND b.user_id = ?`,
            [id, userId]
        );

        if (booking.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        const [items] = await db.query(
            `SELECT bi.*, tt.type_name, tt.visitor_category, tt.nationality_type
             FROM booking_items bi
             JOIN ticket_types tt ON bi.ticket_type_id = tt.ticket_type_id
             WHERE bi.booking_id = ?`,
            [id]
        );

        res.json({
            success: true,
            data: {
                ...booking[0],
                items: items
            }
        });

    } catch (error) {
        console.error('Get booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error fetching booking',
            error: error.message
        });
    }
};

// @desc    Cancel booking
// @route   PUT /api/bookings/:id/cancel
// @access  Private
exports.cancelBooking = async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        await connection.beginTransaction();

        const { id } = req.params;
        const userId = req.user.id;

        // Get booking details
        const [booking] = await connection.query(
            'SELECT * FROM bookings WHERE booking_id = ? AND user_id = ?',
            [id, userId]
        );

        if (booking.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        if (booking[0].booking_status === 'cancelled') {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Booking already cancelled'
            });
        }

        // Update booking status
        await connection.query(
            'UPDATE bookings SET booking_status = ? WHERE booking_id = ?',
            ['cancelled', id]
        );

        // Update capacity
        await connection.query(
            'UPDATE park_capacity SET current_bookings = current_bookings - ? WHERE date = ?',
            [booking[0].total_visitors, booking[0].visit_date]
        );

        await connection.commit();

        res.json({
            success: true,
            message: 'Booking cancelled successfully'
        });

    } catch (error) {
        await connection.rollback();
        console.error('Cancel booking error:', error);
        res.status(500).json({
            success: false,
            message: 'Error cancelling booking',
            error: error.message
        });
    } finally {
        connection.release();
    }
};