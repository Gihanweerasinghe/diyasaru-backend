// backend/routes/paymentRoutes.js
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const crypto = require('crypto');

// @desc    Initiate payment
// @route   POST /api/payment/initiate
// @access  Private
router.post('/initiate', async (req, res) => {
    try {
        const { bookingId } = req.body;

        // Get booking details
        const [booking] = await db.query(
            `SELECT b.*, u.first_name, u.last_name, u.email, u.phone_number
             FROM bookings b
             JOIN users u ON b.user_id = u.user_id
             WHERE b.booking_id = ?`,
            [bookingId]
        );

        if (booking.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        const bookingData = booking[0];

        // PayHere payment data
        const paymentData = {
            merchant_id: process.env.PAYHERE_MERCHANT_ID,
            return_url: process.env.PAYHERE_RETURN_URL,
            cancel_url: process.env.PAYHERE_CANCEL_URL,
            notify_url: process.env.PAYHERE_NOTIFY_URL,
            order_id: bookingData.booking_reference,
            items: `Diyasaru Park Ticket - ${bookingData.booking_reference}`,
            currency: 'LKR',
            amount: parseFloat(bookingData.total_amount).toFixed(2),
            first_name: bookingData.first_name,
            last_name: bookingData.last_name,
            email: bookingData.email,
            phone: bookingData.phone_number,
            address: '',
            city: 'Colombo',
            country: 'Sri Lanka'
        };

        // Generate hash (PayHere requirement)
        const hash = crypto
            .createHash('md5')
            .update(
                process.env.PAYHERE_MERCHANT_ID +
                bookingData.booking_reference +
                parseFloat(bookingData.total_amount).toFixed(2) +
                'LKR' +
                crypto.createHash('md5').update(process.env.PAYHERE_MERCHANT_SECRET).digest('hex').toUpperCase()
            )
            .digest('hex')
            .toUpperCase();

        paymentData.hash = hash;

        res.json({
            success: true,
            data: paymentData,
            sandbox: process.env.PAYHERE_MODE === 'sandbox'
        });

    } catch (error) {
        console.error('Payment initiation error:', error);
        res.status(500).json({
            success: false,
            message: 'Error initiating payment',
            error: error.message
        });
    }
});

// @desc    Payment notification from PayHere
// @route   POST /api/payment/notify
// @access  Public (Called by PayHere)
router.post('/notify', async (req, res) => {
    const connection = await db.getConnection();
    
    try {
        const {
            merchant_id,
            order_id,
            payhere_amount,
            payhere_currency,
            status_code,
            md5sig,
            method,
            payment_id
        } = req.body;

        // Verify hash
        const localHash = crypto
            .createHash('md5')
            .update(
                merchant_id +
                order_id +
                payhere_amount +
                payhere_currency +
                status_code +
                crypto.createHash('md5').update(process.env.PAYHERE_MERCHANT_SECRET).digest('hex').toUpperCase()
            )
            .digest('hex')
            .toUpperCase();

        if (localHash !== md5sig) {
            console.error('Invalid payment hash');
            return res.status(400).send('Invalid hash');
        }

        await connection.beginTransaction();

        // Get booking
        const [booking] = await connection.query(
            'SELECT * FROM bookings WHERE booking_reference = ?',
            [order_id]
        );

        if (booking.length === 0) {
            await connection.rollback();
            return res.status(404).send('Booking not found');
        }

        const bookingId = booking[0].booking_id;

        // Insert payment record
        await connection.query(
            `INSERT INTO payments (booking_id, transaction_id, payment_method, payment_gateway, amount, currency, status, gateway_response, paid_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
                bookingId,
                payment_id,
                method,
                'PayHere',
                payhere_amount,
                payhere_currency,
                status_code === '2' ? 'success' : 'failed',
                JSON.stringify(req.body)
            ]
        );

        // Update booking payment status
        if (status_code === '2') {
            await connection.query(
                'UPDATE bookings SET payment_status = ? WHERE booking_id = ?',
                ['paid', bookingId]
            );
        } else {
            await connection.query(
                'UPDATE bookings SET payment_status = ? WHERE booking_id = ?',
                ['failed', bookingId]
            );
        }

        await connection.commit();

        res.send('OK');

    } catch (error) {
        await connection.rollback();
        console.error('Payment notification error:', error);
        res.status(500).send('Error processing payment');
    } finally {
        connection.release();
    }
});

// @desc    Verify payment status
// @route   GET /api/payment/verify/:bookingReference
// @access  Public
router.get('/verify/:bookingReference', async (req, res) => {
    try {
        const { bookingReference } = req.params;

        const [booking] = await db.query(
            'SELECT payment_status, booking_status FROM bookings WHERE booking_reference = ?',
            [bookingReference]
        );

        if (booking.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Booking not found'
            });
        }

        res.json({
            success: true,
            data: {
                paymentStatus: booking[0].payment_status,
                bookingStatus: booking[0].booking_status
            }
        });

    } catch (error) {
        console.error('Payment verification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error verifying payment',
            error: error.message
        });
    }
});

module.exports = router;